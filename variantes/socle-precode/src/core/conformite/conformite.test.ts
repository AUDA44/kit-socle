import { describe, expect, it } from 'vitest';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import type { JournalBase, StorageAdapter } from '@core/storage/adapter';
import { champsAConfirmer, CONFORMITE, lireConfigConformite, type ConfigConformite } from './config';
import {
  appliquerConservation,
  comptesInactifsAnciens,
  dossiersJournal,
  moisExpires,
  planConservation,
  premierMoisConserve,
} from './conservation';
import { exporterDonneesPersonne, nomFichierExport, sansSecrets } from './exportPersonne';

const NOV_2026 = Date.parse('2026-11-18T10:00:00.000Z');
const ligne = (ts: string, user: string, collection: string, id: string, apres: unknown = null) =>
  JSON.stringify({ ts, user, collection, id, action: 'update', avant: null, apres });

const COMPLETE: ConfigConformite = {
  ...CONFORMITE,
  donneesPersonnelles: {
    ...CONFORMITE.donneesPersonnelles,
    finalite: 'Suivi des demandes',
    baseLegale: 'Intérêt légitime',
    categories: ['Identité'],
  },
  contacts: { responsableTraitement: 'Direction', dpo: 'dpo@exemple.fr', referentAccessibilite: 'a11y@exemple.fr' },
  servicesExternes: [],
};

describe('configuration de conformité (D6)', () => {
  it('src/conformite.json est valide', () => {
    expect(CONFORMITE.version).toBe(1);
  });

  it('refuse une configuration invalide avec un message lisible', () => {
    expect(() => lireConfigConformite({ version: 1 })).toThrow(/src\/conformite\.json invalide : donneesPersonnelles/);
    expect(() => lireConfigConformite({ ...COMPLETE, conservation: { journalMois: 0, comptesInactifsMois: 12 } })).toThrow(/journalMois/);
  });

  it('liste les champs encore « à confirmer »', () => {
    expect(champsAConfirmer(COMPLETE)).toEqual([]);
    expect(champsAConfirmer({ ...COMPLETE, contacts: { ...COMPLETE.contacts, dpo: 'À confirmer' } })).toEqual(['contacts.dpo']);
    const service = {
      nom: 'IA',
      role: 'Sous-traitant',
      donnees: 'Demande',
      condition: 'Activée',
      transfert: 'Hors UE à confirmer',
      garanties: 'Contrat',
    };
    expect(champsAConfirmer(lireConfigConformite({ ...COMPLETE, servicesExternes: [service] }))).toEqual(['servicesExternes[0].transfert']);
    expect(() => lireConfigConformite({ ...COMPLETE, servicesExternes: [{ ...service, garanties: ' ' }] })).toThrow(
      /servicesExternes\.0\.garanties/,
    );
  });
});

describe('durée de conservation', () => {
  it('premier mois conservé et mois expirés', () => {
    expect(premierMoisConserve(NOV_2026, 24)).toBe('2024-11');
    expect(premierMoisConserve(NOV_2026, 11)).toBe('2025-12');
    expect(premierMoisConserve(Date.parse('2026-01-05T00:00:00Z'), 1)).toBe('2025-12');
    expect(moisExpires(['2024-12', '2024-10', '2024-11', '2023-01'], NOV_2026, 24)).toEqual(['2023-01', '2024-10']);
  });

  it('supprime seulement les fichiers mensuels expirés, dans chaque dossier, et purge le journal de la base', async () => {
    const adapter = new MemoryAdapter({
      fichiers: {
        '_admin/_journal/2024-01.ndjson': ligne('2024-01-02T00:00:00Z', 'marie', 'users', 'paul'),
        '_admin/_journal/2026-11.ndjson': ligne('2026-11-02T00:00:00Z', 'marie', 'users', 'paul'),
        'projets/A/_journal/2023-05.ndjson': ligne('2023-05-02T00:00:00Z', 'paul', 'tickets', 'T1'),
        'projets/A/_journal/2025-05.ndjson': ligne('2025-05-02T00:00:00Z', 'paul', 'tickets', 'T1'),
        'projets/A/_journal/notes.txt': 'pas un mois',
      },
    });
    const purges: string[] = [];
    const journalBase: JournalBase = { purgerAvant: async (i) => (purges.push(i), 7), lignesDe: async () => [] };
    const avecBase = Object.assign(Object.create(Object.getPrototypeOf(adapter) as object) as StorageAdapter, adapter, { journalBase });
    const plan = await planConservation(avecBase, ['', '_admin', 'projets/A', 'projets/B'], NOV_2026, 24);
    expect(plan).toEqual({
      limite: '2024-11',
      fichiers: [
        { dossier: '_admin', mois: ['2024-01'] },
        { dossier: 'projets/A', mois: ['2023-05'] },
      ],
      journalBase: true,
    });
    expect(await appliquerConservation(avecBase, plan)).toEqual({ fichiersSupprimes: 2, lignesBaseSupprimees: 7 });
    expect(purges).toEqual(['2024-11-01T00:00:00.000Z']);
    expect(await adapter.exists('_admin/_journal/2024-01.ndjson')).toBe(false);
    expect(await adapter.exists('_admin/_journal/2026-11.ndjson')).toBe(true);
    expect(await adapter.exists('projets/A/_journal/2025-05.ndjson')).toBe(true);
    expect(await adapter.exists('projets/A/_journal/notes.txt')).toBe(true);
  });

  it('dossiers de journal : racine, administration et chaque projet, sans doublon', () => {
    const d = dossiersJournal(['A', 'B', 'A']);
    expect(d.slice(0, 2)).toEqual(['', '_admin']);
    expect(d).toEqual(expect.arrayContaining(['projets/A', 'projets/B']));
    expect(new Set(d).size).toBe(d.length);
  });

  it('signale les comptes désactivés sans connexion récente, jamais les comptes actifs', () => {
    const comptes = [
      { login: 'ancien', nom: 'Ancien', actif: false, derniereConnexion: '2025-01-10T00:00:00.000Z' },
      { login: 'jamais', nom: 'Jamais', actif: false, derniereConnexion: null },
      { login: 'recent', nom: 'Récent', actif: false, derniereConnexion: '2026-10-01T00:00:00.000Z' },
      { login: 'actif', nom: 'Actif', actif: true, derniereConnexion: null },
    ];
    expect(comptesInactifsAnciens(comptes, NOV_2026, 12).map((c) => c.login)).toEqual(['ancien', 'jamais']);
  });
});

describe('droit d’accès : export des données d’une personne', () => {
  const users = {
    collection: 'users',
    records: [
      {
        login: 'paul',
        nom: 'Paul Martin',
        personneId: null,
        profilsProjet: { A: { personneId: 'p_paul0001' } },
        actif: true,
        hash: 'H',
        sel: 'S',
        iterations: 1,
        roles: { A: 'contributeur' },
        derniereConnexion: null,
        doitChangerMotDePasse: false,
      },
      {
        login: 'marie',
        nom: 'Marie',
        personneId: null,
        actif: true,
        hash: 'H2',
        sel: 'S2',
        iterations: 1,
        roles: { '*': 'admin' },
        derniereConnexion: null,
        doitChangerMotDePasse: false,
      },
    ],
  };
  const adapter = () =>
    new MemoryAdapter({
      fichiers: {
        '_admin/users.json': JSON.stringify(users),
        'projets/A/personnes.json': JSON.stringify({
          records: [
            { id: 'p_paul0001', nom: 'Martin', prenom: 'Paul' },
            { id: 'p_autre001', nom: 'Autre' },
          ],
        }),
        'projets/A/_journal/2026-10.ndjson': [
          ligne('2026-10-02T00:00:00.000Z', 'paul', 'tickets', 'T1'),
          ligne('2026-10-03T00:00:00.000Z', 'marie', 'personnes', 'p_paul0001'),
          ligne('2026-10-04T00:00:00.000Z', 'marie', 'personnes', 'p_autre001'),
          ligne('2026-10-05T00:00:00.000Z', 'marie', 'tickets', 'T2'),
        ].join('\n'),
        '_admin/_journal/2026-10.ndjson': ligne('2026-10-01T00:00:00.000Z', 'marie', 'users', 'paul', {
          login: 'paul',
          hash: 'H',
          sel: 'S',
        }),
        'projets/B/personnes.json': JSON.stringify({ records: [] }),
      },
    });
  const projets = ['A', 'B'];

  it('rassemble compte, fiche et journal, sans aucune empreinte de mot de passe', async () => {
    const e = await exporterDonneesPersonne(adapter(), 'paul', projets, NOV_2026);
    expect(e.genereLe).toBe('2026-11-18T10:00:00.000Z');
    expect(e.compte.login).toBe('paul');
    expect(e.projets).toHaveLength(1);
    expect(e.projets[0]?.personne?.id).toBe('p_paul0001');
    // Sur la personne : complet ; ses actions sur d'autres objets : sans contenu (article 15-4).
    expect(e.projets[0]?.journal.map((l) => l.id)).toEqual(['p_paul0001']);
    expect(e.projets[0]?.actions).toEqual([
      { ts: '2026-10-02T00:00:00.000Z', user: 'paul', collection: 'tickets', id: 'T1', action: 'update' },
    ]);
    expect(e.journalAdministration.map((l) => l.id)).toEqual(['paul']);
    expect(JSON.stringify(e)).not.toContain('T2');
    expect(JSON.stringify(e)).not.toMatch(/"(hash|sel|iterations)"/);
    expect(e.journalBase).toBeUndefined();
    expect(e.nonLus).toEqual([]);
  });

  it('projet ou journal de la base illisibles faute de droits : export partiel, signalé', async () => {
    const a = adapter();
    const lireTexte = a.readText.bind(a);
    a.readText = async (chemin: string) => {
      if (chemin.startsWith('projets/B/')) throw new Error('Accès refusé');
      return lireTexte(chemin);
    };
    const avecBase = Object.assign(Object.create(Object.getPrototypeOf(a) as object) as StorageAdapter, a, {
      journalBase: { purgerAvant: async () => 0, lignesDe: async () => Promise.reject(new Error('refus')) },
    });
    const e = await exporterDonneesPersonne(avecBase, 'paul', projets, NOV_2026);
    expect(e.projets.map((p) => p.code)).toEqual(['A']);
    expect(e.nonLus).toEqual(['projet B', 'journal de la base']);
    expect(e.journalBase).toBeUndefined();
  });

  it('ajoute le journal de la base quand il existe (V3) ; compte inconnu refusé', async () => {
    const a = adapter();
    const avecBase = Object.assign(Object.create(Object.getPrototypeOf(a) as object) as StorageAdapter, a, {
      journalBase: {
        purgerAvant: async () => 0,
        lignesDe: async (login: string, ids: readonly string[]) => [{ par: login, ids, apres: { hash: 'x', nom: 'P' } }],
      },
    });
    const e = await exporterDonneesPersonne(avecBase, 'paul', projets, NOV_2026);
    expect(e.journalBase).toEqual([{ par: 'paul', ids: ['paul', 'p_paul0001'], apres: { nom: 'P' } }]);
    await expect(exporterDonneesPersonne(a, 'inconnu', projets, NOV_2026)).rejects.toThrow(/Aucun compte « inconnu »/);
  });

  it('nom de fichier sûr et retrait des secrets à toute profondeur', () => {
    expect(nomFichierExport('jean.dupont', NOV_2026)).toBe('donnees-jean.dupont-2026-11-18.json');
    expect(nomFichierExport('a/b c', NOV_2026)).toBe('donnees-a_b_c-2026-11-18.json');
    expect(sansSecrets({ a: [{ hash: 1, b: { sel: 2, c: 3 } }] })).toEqual({ a: [{ b: { c: 3 } }] });
  });
});

describe('droit d’accès : données des modules', () => {
  it('chaque module joint les objets qui concernent la personne (point d’accroche donneesPersonne)', async () => {
    const { construireRegistre, installerRegistre } = await import('@core/registry/registre');
    installerRegistre(
      construireRegistre([
        {
          id: 'taches',
          nom: 'Tâches',
          routes: [],
          menu: [],
          droits: [],
          collections: [],
          donneesPersonne: async ({ personneId, lire }) =>
            (await lire<{ id: string; personneId: string }>('taches.json')).filter((t) => t.personneId === personneId),
        },
      ]),
    );
    const adapter = new MemoryAdapter({
      fichiers: {
        '_admin/users.json': JSON.stringify({
          records: [{ login: 'paul', nom: 'Paul', personneId: 'p_paul0001', actif: true, roles: {} }],
        }),
        'projets/A/personnes.json': JSON.stringify({ records: [{ id: 'p_paul0001', nom: 'Martin', prenom: 'Paul' }] }),
        'projets/A/taches.json': JSON.stringify({
          records: [
            { id: 'T1', personneId: 'p_paul0001' },
            { id: 'T2', personneId: 'p_autre' },
          ],
        }),
      },
    });
    const e = await exporterDonneesPersonne(adapter, 'paul', ['A'], NOV_2026);
    expect(e.projets[0]?.modules).toEqual({ taches: [{ id: 'T1', personneId: 'p_paul0001' }] });
  });
});
