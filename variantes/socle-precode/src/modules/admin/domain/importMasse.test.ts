import { describe, expect, it } from 'vitest';
import type { Personne } from '@core/annuaire/domain/types';
import type { Utilisateur } from '@core/domain/types';
import {
  CHAMPS_IMPORT_UTILISATEURS,
  convertirTableauUtilisateurs,
  champsObligatoiresManquants,
  parserTableauUtilisateurs,
  planifierImportUtilisateurs,
  proposerCorrespondancesUtilisateurs,
  type ContexteImportUtilisateur,
  type LigneImportUtilisateur,
} from './importMasse';

const personne: Personne = {
  id: 'p_aaaaaaaa',
  nom: 'Martin',
  prenom: 'Hugo',
  initiales: 'HM',
  couleur: '#4F46E5',
  societe: null,
  fonction: null,
  entite: null,
  email: 'hugo.martin@exemple.fr',
  alias: [],
};

const admin: Utilisateur = {
  login: 'admin.demo',
  personneId: null,
  nom: 'Admin Démo',
  actif: true,
  hash: 'hash',
  sel: 'sel',
  iterations: 600000,
  doitChangerMotDePasse: false,
  roles: { 'DEMO-2026': 'admin' },
  derniereConnexion: null,
};

const contexte: ContexteImportUtilisateur = {
  utilisateurs: [admin],
  projets: [{ code: 'DEMO-2026', actif: true }],
  personnesParProjet: { 'DEMO-2026': [personne] },
};

function ligne(partiel: Partial<LigneImportUtilisateur> = {}): LigneImportUtilisateur {
  return {
    numero: 2,
    identifiant: 'hugo.martin',
    prenom: 'Hugo',
    nom: 'Martin',
    nomAffichage: '',
    email: 'hugo.martin@exemple.fr',
    projet: 'DEMO-2026',
    roleBrut: 'Lecteur',
    role: 'lecteur',
    ...partiel,
  };
}

describe('tableaux d’import utilisateur', () => {
  it('lit un CSV UTF-8, les champs guillemetés et les retours dans une cellule', () => {
    const table = parserTableauUtilisateurs(
      '\uFEFFIdentifiant;Prénom;Nom;Projet;Rôle\r\nhugo.martin;Hugo;Martin;DEMO-2026;Lecteur\r\n' +
        '"a.martin";"Anne";"Martin";"DEMO-2026";"Équipe"',
    );
    expect(table.separateur).toBe(';');
    expect(table.lignes).toHaveLength(2);
    const mapping = proposerCorrespondancesUtilisateurs(table.entetes);
    expect(champsObligatoiresManquants(mapping)).toEqual([]);
    const resultats = convertirTableauUtilisateurs(table, mapping);
    expect(resultats[1]).toMatchObject({ identifiant: 'a.martin', prenom: 'Anne', role: 'contributeur' });
    expect(CHAMPS_IMPORT_UTILISATEURS).toHaveLength(7);
  });

  it('gère les tabulations, les guillemets échappés et les en-têtes libres à mapper', () => {
    const table = parserTableauUtilisateurs('Login\tPrénom\tNom\tProgram\n"l""equipe"\tLéa\tMartin\tDEMO-2026');
    expect(table.separateur).toBe('\t');
    expect(table.lignes[0]?.cellules[0]).toBe('l"equipe');
    expect(champsObligatoiresManquants(proposerCorrespondancesUtilisateurs(table.entetes))).toContain('projet');
  });

  it('refuse un guillemet non fermé et un tableau sans données', () => {
    expect(() => parserTableauUtilisateurs('Identifiant;Nom\n"login;Martin')).toThrow(/guillemet non fermé/);
    expect(() => parserTableauUtilisateurs('Identifiant;Nom')).toThrow(/au moins une personne/);
  });
});

describe('plan d’import des comptes', () => {
  it('refuse dès l’aperçu un identifiant supprimé, sans empêcher un nouvel identifiant', () => {
    const plan = planifierImportUtilisateurs(
      [ligne(), ligne({ numero: 3, identifiant: 'hugo.martin.2', email: 'autre@exemple.test' })],
      { ...contexte, identifiantsSupprimes: ['hugo.martin'] },
      {
        mode: 'ajouter',
        misesAJourSelectionnees: new Set(),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: false,
        arbitragesIdentite: { '3:DEMO-2026': '__aucun__' },
      },
    );
    expect(plan.lignes[0]?.statut).toBe('invalide');
    expect(plan.lignes[0]?.erreurs.join(' ')).toContain('compte supprimé');
    expect(plan.comptesCrees).toBe(1);
  });

  it('propose le Lecteur, rapproche une identité unique et laisse les comptes existants inchangés', () => {
    const plan = planifierImportUtilisateurs(
      [
        ligne({ identifiant: 'nouveau.martin', numero: 2, role: null, roleBrut: '' }),
        ligne({ identifiant: 'admin.demo', numero: 3, email: '' }),
      ],
      contexte,
      {
        mode: 'ajouter',
        misesAJourSelectionnees: new Set(),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: false,
        arbitragesIdentite: {},
      },
    );
    expect(plan.lignes[0]).toMatchObject({ statut: 'creation', candidatPersonneId: personne.id });
    expect(plan.lignes[0]?.avertissements).toContain('Aucun rôle indiqué : le rôle Lecteur sera proposé.');
    expect(plan.lignes[1]?.statut).toBe('existant');
    expect(plan.comptesCrees).toBe(1);
    expect(plan.comptesExistants).toBe(1);
  });

  it('ne compte pas les personnes ni les droits des comptes existants laissés inchangés', () => {
    const plan = planifierImportUtilisateurs(
      [
        ligne({
          identifiant: 'admin.demo',
          prenom: 'Personne',
          nom: 'Sans lien',
          email: 'personne.sans.lien@exemple.fr',
          role: 'contributeur',
          roleBrut: 'Équipe',
        }),
      ],
      contexte,
      {
        mode: 'ajouter',
        misesAJourSelectionnees: new Set(),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: true,
        arbitragesIdentite: {},
      },
    );
    expect(plan.lignes[0]?.statut).toBe('existant');
    expect(plan.personnesLiees).toBe(0);
    expect(plan.personnesACreer).toBe(0);
    expect(plan.droitsProposes).toBe(0);
  });

  it('permet de rassembler plusieurs projets pour un identifiant sans dupliquer le compte', () => {
    const plan = planifierImportUtilisateurs(
      [ligne({ projet: 'DEMO-2026', numero: 2 }), ligne({ projet: 'VO-2027', numero: 3 })],
      {
        ...contexte,
        projets: [...contexte.projets, { code: 'VO-2027', actif: true }],
        personnesParProjet: { 'DEMO-2026': [personne], 'VO-2027': [] },
      },
      {
        mode: 'ajouter',
        misesAJourSelectionnees: new Set(),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: false,
        arbitragesIdentite: {},
      },
    );
    expect(plan.lignes.every((item) => item.statut === 'creation')).toBe(true);
    expect(plan.comptesCrees).toBe(1);
    expect(plan.personnesLiees).toBe(1);
  });

  it('détecte login invalide, doublons de lignes, projet inconnu, e-mails ambigus', () => {
    const plan = planifierImportUtilisateurs(
      [
        ligne({ identifiant: 'login invalide', numero: 2, projet: 'DEMO-2026' }),
        ligne({ identifiant: 'login invalide', numero: 3, projet: 'DEMO-2026' }),
        ligne({ identifiant: 'autre.login', numero: 4, projet: 'INCONNU' }),
      ],
      contexte,
      {
        mode: 'ajouter',
        misesAJourSelectionnees: new Set(),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: false,
        arbitragesIdentite: {},
      },
    );
    expect(plan.lignes.every((item) => item.statut === 'invalide')).toBe(true);
    expect(plan.lignes[0]?.erreurs.join(' ')).toMatch(/Lettres sans accent/);
    expect(plan.lignes[1]?.erreurs.join(' ')).toMatch(/plusieurs fois/);
    expect(plan.lignes[2]?.erreurs.join(' ')).toMatch(/projet/);
    expect(plan.lignesRejetees).toBe(3);
  });

  it('requiert une confirmation pour un rôle administrateur et permet l’aperçu des différences sélectionnées', () => {
    const ligneAdmin = ligne({
      identifiant: 'admin.demo',
      role: 'admin',
      roleBrut: 'Administrateur',
      email: '',
      nomAffichage: 'Admin renommé',
    });
    const options = {
      mode: 'mettre-a-jour' as const,
      misesAJourSelectionnees: new Set(['admin.demo']),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes: false,
      arbitragesIdentite: { '2:DEMO-2026': '__aucun__' },
    };
    expect(planifierImportUtilisateurs([ligneAdmin], contexte, options).lignes[0]?.statut).toBe('invalide');
    const confirme = planifierImportUtilisateurs([ligneAdmin], contexte, { ...options, confirmerRolesAdmin: true });
    expect(confirme.lignes[0]).toMatchObject({ statut: 'mise-a-jour', changements: ['Nom d’affichage'] });
  });

  it('ne met pas à jour un compte existant sans sélection explicite et bloque les divergences d’identité', () => {
    const nonSelectionne = planifierImportUtilisateurs([ligne({ identifiant: 'admin.demo' })], contexte, {
      mode: 'mettre-a-jour',
      misesAJourSelectionnees: new Set(),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes: false,
      arbitragesIdentite: {},
    });
    expect(nonSelectionne.lignes[0]?.statut).toBe('existant');

    const divergence = planifierImportUtilisateurs([ligne({ email: 'autre@exemple.fr' })], contexte, {
      mode: 'ajouter',
      misesAJourSelectionnees: new Set(),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes: false,
      arbitragesIdentite: {},
    });
    expect(divergence.lignes[0]?.statut).toBe('invalide');
    expect(divergence.lignes[0]?.erreurs.join(' ')).toMatch(/e-mail et le nom/);
  });

  it('demande un choix explicite lorsque l’adresse est partagée dans l’annuaire', () => {
    const autre: Personne = { ...personne, id: 'p_bbbbbbbb', prenom: 'Anne' };
    const contexteAvecEmailAmbigu: ContexteImportUtilisateur = {
      ...contexte,
      personnesParProjet: { 'DEMO-2026': [personne, autre] },
    };
    const plan = planifierImportUtilisateurs([ligne()], contexteAvecEmailAmbigu, {
      mode: 'ajouter',
      misesAJourSelectionnees: new Set(),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes: false,
      arbitragesIdentite: {},
    });
    expect(plan.lignes[0]?.statut).toBe('invalide');
    expect(plan.lignes[0]?.candidatsPersonnes).toHaveLength(2);
    const arbitre = planifierImportUtilisateurs([ligne()], contexteAvecEmailAmbigu, {
      mode: 'ajouter',
      misesAJourSelectionnees: new Set(),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes: false,
      arbitragesIdentite: { '2:DEMO-2026': personne.id },
    });
    expect(arbitre.lignes[0]).toMatchObject({ statut: 'creation', candidatPersonneId: personne.id });
  });

  it('rejette les adresses répétées pour des identifiants distincts dans un même projet', () => {
    const plan = planifierImportUtilisateurs(
      [ligne({ identifiant: 'lea.martin' }), ligne({ identifiant: 'anne.martin', prenom: 'Anne' })],
      contexte,
      {
        mode: 'ajouter',
        misesAJourSelectionnees: new Set(),
        confirmerRolesAdmin: false,
        creerPersonnesManquantes: false,
        arbitragesIdentite: {},
      },
    );
    expect(plan.lignes.map((item) => item.statut)).toEqual(['invalide', 'invalide']);
    expect(plan.lignes[0]?.erreurs.join(' ')).toMatch(/plusieurs identifiants/);
  });

  it('prépare 100 comptes avec des rôles de projet distincts sans fusionner les identifiants', () => {
    const lignes = Array.from({ length: 100 }, (_, index) =>
      ligne({
        numero: index + 2,
        identifiant: `utilisateur.${index + 1}`,
        prenom: 'Utilisateur',
        nom: String(index + 1),
        email: `utilisateur.${index + 1}@exemple.fr`,
        role: 'contributeur',
        roleBrut: 'Équipe',
      }),
    );
    const plan = planifierImportUtilisateurs(lignes, contexte, {
      mode: 'ajouter',
      misesAJourSelectionnees: new Set(),
      confirmerRolesAdmin: false,
      creerPersonnesManquantes: false,
      arbitragesIdentite: {},
    });
    expect(plan.comptesCrees).toBe(100);
    expect(plan.droitsProposes).toBe(100);
    expect(plan.lignes.every((item) => item.statut === 'creation')).toBe(true);
  });
});
