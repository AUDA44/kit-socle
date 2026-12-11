import '@/testRegistre';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import { Depot } from '@core/storage/repository';
import { optionsProjetParDefaut } from '@core/projet/domain/projet';
import type { Projet, Utilisateur } from '@core/domain/types';
import type { Empreinte } from '@core/auth/crypto';
import { chargerContexteImportUtilisateurs, appliquerImportUtilisateursEnMasse, ImportUtilisateursPartielError } from './importMasse';
import { planifierImportUtilisateurs, type LigneImportUtilisateur } from '../domain/importMasse';
import { creerIdentite } from '@core/storage/identite';
import { ErreurStockage } from '@core/storage/errors';

const projet: Projet = {
  code: 'DEMO-2026',
  nom: 'Projet test',
  dossier: 'projets/DEMO-2026',
  actif: true,
  options: optionsProjetParDefaut(),
};

class AdaptateurAvecEchecComptes extends MemoryAdapter {
  echouerProchaineEcritureCompte = false;

  override async writeText(path: string, text: string): Promise<void> {
    if (this.echouerProchaineEcritureCompte && path === '_admin/users.json') {
      this.echouerProchaineEcritureCompte = false;
      throw new Error('Écriture de comptes indisponible.');
    }
    await super.writeText(path, text);
  }
}

function ligne(partiel: Partial<LigneImportUtilisateur> = {}): LigneImportUtilisateur {
  return {
    numero: 2,
    identifiant: 'lea.martin',
    prenom: 'Léa',
    nom: 'Martin',
    nomAffichage: 'Léa Martin',
    email: 'lea.martin@exemple.fr',
    projet: 'DEMO-2026',
    roleBrut: 'Lecteur',
    role: 'lecteur',
    ...partiel,
  };
}

const hacherTest = async (): Promise<Empreinte> => ({
  hash: 'hachage-opaque-de-test',
  sel: 'sel-de-test',
  iterations: 600000,
});

describe('application d’un import utilisateur en masse', () => {
  let adapter: AdaptateurAvecEchecComptes;
  let depot: Depot;

  beforeEach(() => {
    adapter = new AdaptateurAvecEchecComptes();
    depot = new Depot({
      adapter,
      dossierProjet: projet.dossier,
      identite: creerIdentite('admin.demo', 'Admin Démo'),
    });
  });

  async function planifier(lignes: readonly LigneImportUtilisateur[], creerPersonnesManquantes = false) {
    const contexteCharge = await chargerContexteImportUtilisateurs(depot, [projet]);
    const plan = planifierImportUtilisateurs(lignes, contexteCharge.contexte, {
      mode: 'ajouter',
      misesAJourSelectionnees: new Set(),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes,
      arbitragesIdentite: {},
    });
    return { contexteCharge, plan };
  }

  it('charge les identifiants supprimés et les rejette avant toute confirmation', async () => {
    const initial = await planifier([ligne()]);
    await appliquerImportUtilisateursEnMasse(depot, [projet], initial.contexteCharge, initial.plan, { hacher: hacherTest });
    await depot.mutate('users', (fichier) => ({ ...fichier, records: [] }), { motif: 'Suppression de test' });
    const nouveau = await planifier([ligne()]);
    expect(nouveau.contexteCharge.contexte.identifiantsSupprimes).toContain('lea.martin');
    expect(nouveau.plan.lignes[0]?.erreurs.join(' ')).toContain('compte supprimé');
    expect(nouveau.plan.comptesCrees).toBe(0);
  });

  it('conserve un message affichable après échec d’écriture et permet de créer deux comptes à la reprise', async () => {
    const lignes = [
      ligne(),
      ligne({ numero: 3, identifiant: 'ines.robert', prenom: 'Inès', nom: 'Robert', email: 'ines.robert@exemple.test' }),
    ];
    const initial = await planifier(lignes);
    adapter.echouerProchaineEcritureCompte = true;
    await expect(
      appliquerImportUtilisateursEnMasse(depot, [projet], initial.contexteCharge, initial.plan, { hacher: hacherTest }),
    ).rejects.toMatchObject({ message: 'Écriture de comptes indisponible.' });
    expect(new ImportUtilisateursPartielError('Écriture de comptes indisponible.', 0)).toBeInstanceOf(ErreurStockage);
    const reprise = await planifier(lignes);
    const resultat = await appliquerImportUtilisateursEnMasse(depot, [projet], reprise.contexteCharge, reprise.plan, {
      hacher: hacherTest,
    });
    expect(resultat.comptesCrees).toBe(2);
    expect(resultat.secretsTemporaires).toHaveLength(2);
    expect(new Set(resultat.secretsTemporaires.map((s) => s.motDePasse)).size).toBe(2);
    expect((await depot.load('users', { recharger: true })).records).toHaveLength(2);
  });

  it('hache les nouveaux comptes, impose un changement de mot de passe et ne persiste pas le secret', async () => {
    const { contexteCharge, plan } = await planifier([ligne()]);
    const resultat = await appliquerImportUtilisateursEnMasse(depot, [projet], contexteCharge, plan, { hacher: hacherTest });
    const comptes = (await depot.load('users', { recharger: true })).records;
    const compte = comptes.find((item) => item.login === 'lea.martin');
    expect(resultat.comptesCrees).toBe(1);
    expect(resultat.secretsTemporaires).toHaveLength(1);
    expect(compte).toMatchObject({ doitChangerMotDePasse: true, roles: { 'DEMO-2026': 'lecteur' } });
    expect(JSON.stringify(comptes)).not.toContain(resultat.secretsTemporaires[0]?.motDePasse);
  });

  it('laisse un second import identique sans création ni écriture en double', async () => {
    const premier = await planifier([ligne()]);
    await appliquerImportUtilisateursEnMasse(depot, [projet], premier.contexteCharge, premier.plan, { hacher: hacherTest });

    const second = await planifier([ligne()]);
    expect(second.plan).toMatchObject({ comptesCrees: 0, comptesExistants: 1, personnesACreer: 0 });
    expect(second.plan.lignes[0]?.statut).toBe('existant');
    expect(second.plan.lignes.filter((item) => item.statut === 'creation')).toHaveLength(0);
    expect((await depot.load('users', { recharger: true })).records).toHaveLength(1);
  });

  it('met à jour un profil sélectionné sans toucher aux autres projets ni aux données d’authentification', async () => {
    const existant: Utilisateur = {
      login: 'lea.martin',
      nom: 'Léa Martin',
      personneId: null,
      profilsProjet: {
        'DEMO-2026': { personneId: null, email: 'lea.ancienne@exemple.fr' },
        'VO-2027': { personneId: 'p_autre001', email: 'lea.autre@exemple.fr' },
      },
      actif: false,
      hash: 'hachage-initial',
      sel: 'sel-initial',
      iterations: 600000,
      doitChangerMotDePasse: false,
      roles: { 'DEMO-2026': 'lecteur', 'VO-2027': 'contributeur' },
      derniereConnexion: '2026-10-19T10:00:00.000Z',
    };
    await depot.mutate('users', (fichier) => ({ ...fichier, records: [...fichier.records, existant] }), {
      motif: 'Préparation du compte existant',
    });
    const contexteCharge = await chargerContexteImportUtilisateurs(depot, [projet]);
    const plan = planifierImportUtilisateurs(
      [
        ligne({
          nomAffichage: 'Léa M.',
          email: 'lea.nouvelle@exemple.fr',
        }),
      ],
      contexteCharge.contexte,
      {
        mode: 'mettre-a-jour',
        misesAJourSelectionnees: new Set(['lea.martin']),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: false,
        arbitragesIdentite: {},
      },
    );
    const resultat = await appliquerImportUtilisateursEnMasse(depot, [projet], contexteCharge, plan, { hacher: hacherTest });
    const compte = (await depot.load('users', { recharger: true })).records.find((item) => item.login === 'lea.martin');
    expect(resultat.comptesMisAJour).toBe(1);
    expect(compte).toMatchObject({
      nom: 'Léa M.',
      actif: false,
      hash: 'hachage-initial',
      sel: 'sel-initial',
      doitChangerMotDePasse: false,
      roles: { 'DEMO-2026': 'lecteur', 'VO-2027': 'contributeur' },
      profilsProjet: {
        'DEMO-2026': { email: 'lea.nouvelle@exemple.fr' },
        'VO-2027': { email: 'lea.autre@exemple.fr' },
      },
    });
  });

  it('enregistre d’abord une personne, signale l’échec compte puis reprend sans doublon', async () => {
    const { contexteCharge, plan } = await planifier([ligne()], true);
    adapter.echouerProchaineEcritureCompte = true;
    await expect(appliquerImportUtilisateursEnMasse(depot, [projet], contexteCharge, plan, { hacher: hacherTest })).rejects.toBeInstanceOf(
      ImportUtilisateursPartielError,
    );
    expect((await depot.load('personnes', { recharger: true })).records).toHaveLength(1);
    expect((await depot.load('users', { recharger: true })).records).toHaveLength(0);

    const reprise = await planifier([ligne()], true);
    const resultat = await appliquerImportUtilisateursEnMasse(depot, [projet], reprise.contexteCharge, reprise.plan, {
      hacher: hacherTest,
    });
    const personnes = (await depot.load('personnes', { recharger: true })).records;
    const comptes = (await depot.load('users', { recharger: true })).records;
    expect(resultat.comptesCrees).toBe(1);
    expect(personnes).toHaveLength(1);
    expect(comptes).toHaveLength(1);
    expect(comptes[0]?.profilsProjet?.['DEMO-2026']?.personneId).toBe(personnes[0]?.id);
  });

  it('refuse un aperçu dont la version des comptes a changé avant l’écriture', async () => {
    const { contexteCharge, plan } = await planifier([ligne()]);
    await depot.mutate(
      'users',
      (fichier) => ({
        ...fichier,
        records: [
          {
            login: 'concurrent',
            nom: 'Compte concurrent',
            personneId: null,
            actif: true,
            hash: 'empreinte',
            sel: 'sel',
            iterations: 600000,
            doitChangerMotDePasse: true,
            roles: { 'DEMO-2026': 'lecteur' as const },
            derniereConnexion: null,
          },
        ],
      }),
      { motif: 'Test de concurrence' },
    );
    await expect(appliquerImportUtilisateursEnMasse(depot, [projet], contexteCharge, plan, { hacher: hacherTest })).rejects.toThrow(
      /a changé depuis l’aperçu/,
    );
    expect((await depot.load('users', { recharger: true })).records.map((item) => item.login)).toEqual(['concurrent']);
  });
});
