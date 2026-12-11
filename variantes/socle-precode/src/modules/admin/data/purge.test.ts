import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { hacherMotDePasse } from '@core/auth/crypto';
import { creerIdentite } from '@core/storage/identite';
import { Depot } from '@core/storage/repository';
import { Instantanes } from '@core/storage/snapshots';
import { creerAdaptateurDemo } from '@/demo/amorcage';
import { controlerPurge, preparerPurge, purgerProjet } from './operations';

async function depotDemo(): Promise<Depot> {
  const adapter = await creerAdaptateurDemo('2026-10-19T08:00:00.000Z');
  const depot = new Depot({ adapter, dossierProjet: 'projets/DEMO-2026', identite: creerIdentite('admin.demo', 'Admin Démo') });
  // Une vue enregistrée, pour vérifier qu'une collection du projet est bien vidée (ou conservée).
  await depot.mutate('vues', (f) => ({
    ...f,
    records: [{ id: 'vue_demo0001', nom: 'Mes objets', ecran: 'accueil', filtres: {}, partagee: false, auteur: 'admin.demo' }],
  }));
  return depot;
}

describe('purge du projet', () => {
  it('exige le code du projet puis le bon mot de passe', async () => {
    const empreinte = await hacherMotDePasse('Secret2026', { iterations: 1_000 });
    const attendu = { codeProjet: 'DEMO-2026', empreinte };
    expect(await controlerPurge({ codeSaisi: 'DEMO-2025', motDePasse: 'Secret2026' }, attendu)).toContain('code du projet');
    expect(await controlerPurge({ codeSaisi: 'demo-2026', motDePasse: '' }, attendu)).toContain('mot de passe');
    expect(await controlerPurge({ codeSaisi: 'demo-2026', motDePasse: 'Faux' }, attendu)).toBe('Le mot de passe est incorrect.');
    expect(await controlerPurge({ codeSaisi: ' demo-2026 ', motDePasse: 'Secret2026' }, attendu)).toBeNull();
    // V2/V3 : empreinte masquée ('masque'), le service vérifie le mot de passe.
    const distant = {
      codeProjet: 'DEMO-2026',
      empreinte: { hash: 'masque', sel: 'masque', iterations: 1 },
      verifier: async (m: string) => m === 'Secret2026',
    };
    expect(await controlerPurge({ codeSaisi: 'demo-2026', motDePasse: 'Secret2026' }, distant)).toBeNull();
    expect(await controlerPurge({ codeSaisi: 'demo-2026', motDePasse: 'Faux' }, distant)).toBe('Le mot de passe est incorrect.');
  });

  it('crée un instantané « avant purge » puis vide seulement les collections choisies', async () => {
    const depot = await depotDemo();
    expect((await depot.load('vues')).records.length).toBeGreaterThan(0);
    const personnesAvant = (await depot.load('personnes')).records.length;
    expect(personnesAvant).toBeGreaterThan(0);

    const resultat = await purgerProjet(depot, { collections: ['vues'], oublierModelesImport: true });

    expect(resultat.collections).toEqual(['vues']);
    expect((await depot.load('vues', { recharger: true })).records).toEqual([]);
    expect((await depot.load('personnes', { recharger: true })).records).toHaveLength(personnesAvant);
    expect((await depot.load('projet', { recharger: true })).parametres.modelesImport).toEqual({});
    const instantanes = await new Instantanes(depot).lister();
    expect(instantanes.find((i) => i.nom === resultat.avantPurge)?.motif).toBe('avant-purge');
  });

  it('refuse une purge sans rien à vider', async () => {
    const depot = await depotDemo();
    await expect(purgerProjet(depot, { collections: [], oublierModelesImport: false })).rejects.toThrow('au moins un élément');
  });
  it('conserve comptes et annuaire par défaut, même si personnes figure dans une ancienne demande', async () => {
    const depot = await depotDemo();
    const users = (await depot.load('users')).records;
    const personnes = (await depot.load('personnes')).records;
    await purgerProjet(depot, { collections: ['vues', 'personnes'], oublierModelesImport: false });
    expect((await depot.load('users')).records).toEqual(users);
    expect((await depot.load('personnes')).records).toEqual(personnes);
  });
  it('supprime les comptes exclusifs, retire seulement les accès multiprojets et protège les administrateurs et références', async () => {
    const depot = await depotDemo();
    await depot.mutate('users', (f) => ({
      ...f,
      records: f.records.map((c) =>
        c.login === 'lecteur.demo'
          ? { ...c, roles: { 'DEMO-2026': 'lecteur' as const } }
          : c.login === 'contributeur.demo'
            ? { ...c, roles: { 'DEMO-2026': 'contributeur' as const, AUTRE: 'lecteur' as const } }
            : c,
      ),
    }));
    const demande = {
      collections: ['vues' as const],
      oublierModelesImport: false,
      supprimerUtilisateurs: true,
      supprimerAnnuaire: true,
    };
    const plan = await preparerPurge(depot, demande);
    expect(plan.supprimes).toContain('lecteur.demo');
    expect(plan.retires).toContain('contributeur.demo');
    expect(plan.personnes).not.toContain('p_camroy01');
    await purgerProjet(depot, demande, plan);
    const comptes = (await depot.load('users')).records;
    expect(comptes.some((c) => c.login === 'lecteur.demo')).toBe(false);
    expect(comptes.find((c) => c.login === 'contributeur.demo')?.roles).toEqual({ AUTRE: 'lecteur' });
    expect(comptes.find((c) => c.login === 'admin.demo')?.roles['*']).toBe('admin');
    expect((await depot.load('personnes')).records.some((p) => p.id === 'p_camroy01')).toBe(true);
  });
  it('refuse un aperçu périmé avant toute suppression', async () => {
    const depot = await depotDemo();
    const demande = { collections: ['vues' as const], oublierModelesImport: false, supprimerAnnuaire: true };
    const plan = await preparerPurge(depot, demande);
    await depot.mutate('users', (f) => ({
      ...f,
      records: f.records.map((c) => (c.login === 'lecteur.demo' ? { ...c, nom: 'Autre nom' } : c)),
    }));
    await expect(purgerProjet(depot, demande, plan)).rejects.toThrow('changé depuis');
    expect((await depot.load('vues')).records.length).toBeGreaterThan(0);
  });
});
