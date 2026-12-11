import '@/testRegistre';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FichierCollection } from '@core/domain/types';
import type { VueEnregistree } from '@core/vues/domain/types';
import type { FichierTexte } from './adapter';
import { ConflitVersionError, DonneesInvalidesError, FichierInvalideError, VerrouOccupeError } from './errors';
import { MemoryAdapter } from './memoryAdapter';
import { cheminFichier, dossierTechnique, ligneDuProbleme, type EvenementDepot } from './repository';
import { CAMILLE, depot, DOSSIER, dossierAvecVues, fichierVues, HUGO, lireJson, T0, vue } from './testOutils';

const VUES = `${DOSSIER}/vues.json`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

const ajouterVue = (v: VueEnregistree) => (f: FichierCollection<VueEnregistree>) => ({ ...f, records: [...f.records, v] });

/** Adaptateur qui laisse un « autre poste » écrire juste avant le contrôle de version (2ᵉ lecture du fichier). */
class AdapterConcurrent extends MemoryAdapter {
  lectures = 0;
  interventions = 0;
  constructor(
    private readonly cible: string,
    private readonly maxInterventions: number,
    init: MemoryAdapter,
  ) {
    super();
    this.copierDepuis = init;
  }
  private copierDepuis: MemoryAdapter | null;
  override async readText(path: string): Promise<FichierTexte | null> {
    if (this.copierDepuis) {
      const source = this.copierDepuis;
      this.copierDepuis = null;
      const lu = await source.readText(this.cible);
      if (lu) await super.writeText(this.cible, lu.text);
    }
    if (path === this.cible) {
      this.lectures++;
      if (this.lectures % 2 === 0 && this.interventions < this.maxInterventions) {
        this.interventions++;
        const actuel = JSON.parse((await super.readText(path))?.text ?? '{}') as FichierCollection<VueEnregistree>;
        await super.writeText(path, fichierVues([...actuel.records, vue(`vue_ext0000${this.interventions}`)], actuel.version + 1));
      }
    }
    return super.readText(path);
  }
}

describe('chemins', () => {
  it('fichiers racine, admin et projet ; dossier technique voisin', () => {
    expect(cheminFichier('projets', DOSSIER)).toBe('projets.json');
    expect(cheminFichier('users', DOSSIER)).toBe('_admin/users.json');
    expect(cheminFichier('personnes', DOSSIER)).toBe(`${DOSSIER}/personnes.json`);
    expect(cheminFichier('projet', DOSSIER)).toBe(`${DOSSIER}/projet.json`);
    expect(dossierTechnique('projets.json')).toBe('');
    expect(dossierTechnique('_admin/users.json')).toBe('_admin');
    expect(dossierTechnique(`${DOSSIER}/personnes.json`)).toBe(DOSSIER);
  });

  it('ligneDuProbleme retrouve la ligne d’un champ en erreur', () => {
    const texte = fichierVues([vue('vue_00000001'), vue('vue_00000002')]);
    const donnees = JSON.parse(texte) as unknown;
    const ligne = ligneDuProbleme(texte, donnees, ['records', 1, 'nom']);
    expect(ligne).not.toBeNull();
    expect(texte.split('\n')[(ligne ?? 1) - 1]).toContain('"nom": "Vue vue_00000002"');
  });
});

describe('Depot : lecture', () => {
  it('charge, valide et met en cache', async () => {
    const d = depot(dossierAvecVues(), HUGO);
    const vues = await d.load('vues');
    expect(vues.version).toBe(1);
    expect(vues.records).toHaveLength(1);
    expect(d.enCache('vues')).toBe(vues);
  });

  it('fichier absent = collection vide en version 0', async () => {
    const d = depot(new MemoryAdapter(), HUGO);
    const personnes = await d.load('personnes');
    expect(personnes).toMatchObject({ collection: 'personnes', version: 0, records: [] });
  });

  it('fichier JSON cassé : erreur avec numéro de ligne, rien n’est écrit, événement invalide', async () => {
    const adapter = new MemoryAdapter();
    const casse = '{\n  "collection": "vues",\n  "version": 2,\n  oups\n}';
    await adapter.writeText(VUES, casse);
    const d = depot(adapter, HUGO);
    const evenements: EvenementDepot[] = [];
    d.on((e) => evenements.push(e));
    const erreur = await d.load('vues').catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(FichierInvalideError);
    expect((erreur as FichierInvalideError).ligne).toBe(4);
    expect((erreur as Error).message).toContain('vues.json est illisible (ligne 4)');
    await expect(d.mutate('vues', ajouterVue(vue('vue_00000009')))).rejects.toBeInstanceOf(FichierInvalideError);
    expect((await adapter.readText(VUES))?.text).toBe(casse);
    expect(await adapter.exists(`${DOSSIER}/_locks/vues.lock`)).toBe(false);
    expect(evenements.some((e) => e.type === 'invalide' && e.fichier === 'vues.json')).toBe(true);
    expect(d.erreur('vues')).toBeInstanceOf(FichierInvalideError);
  });

  it('fichier non conforme au schéma : erreur en français, ligne du champ fautif', async () => {
    const adapter = new MemoryAdapter();
    const texte = fichierVues([vue('vue_00000001')]).replace('"ecran": "tickets"', '"ecran": 42');
    await adapter.writeText(VUES, texte);
    const erreur = (await depot(adapter, HUGO)
      .load('vues')
      .catch((e: unknown) => e)) as FichierInvalideError;
    expect(erreur).toBeInstanceOf(FichierInvalideError);
    expect(erreur.ligne).not.toBeNull();
    expect(texte.split('\n')[(erreur.ligne ?? 1) - 1]).toContain('"ecran": 42');
  });

  it('chargerTout liste les fichiers invalides sans lever', async () => {
    const adapter = dossierAvecVues();
    await adapter.writeText(`${DOSSIER}/personnes.json`, 'pas du json');
    const { invalides } = await depot(adapter, HUGO).chargerTout();
    expect(invalides.map((i) => i.cle)).toEqual(['personnes']);
  });
});

describe('Depot : écriture', () => {
  it('écrit version + 1, updatedAt, updatedBy ; copie avant écriture et journal avant/après', async () => {
    const adapter = dossierAvecVues();
    const d = depot(adapter, HUGO);
    const r = await d.mutate('vues', (f) => ({
      ...f,
      records: [{ ...(f.records[0] as VueEnregistree), nom: 'Renommée' }, vue('vue_00000002')],
    }));
    expect(r).toMatchObject({ version: 2, tentatives: 1, ecrit: true });
    const ecrit = (await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>;
    expect(ecrit).toMatchObject({ version: 2, updatedAt: '2026-10-20T08:00:00.000Z', updatedBy: 'h.martin' });
    expect(ecrit.records.map((v) => v.nom)).toEqual(['Renommée', 'Vue vue_00000002']);

    const copies = await d.copies('vues');
    expect(copies.map((c) => c.nom)).toEqual(['20261020-080000.json']);
    expect((await adapter.readText(copies[0]?.chemin ?? ''))?.text).toBe(fichierVues([vue('vue_00000001')]));

    const { lignes } = await d.journal('vues').lire();
    expect(lignes).toEqual([
      {
        ts: '2026-10-20T08:00:00.000Z',
        user: 'h.martin',
        collection: 'vues',
        id: 'vue_00000001',
        action: 'update',
        avant: { nom: 'Vue vue_00000001' },
        apres: { nom: 'Renommée' },
      },
      {
        ts: '2026-10-20T08:00:00.000Z',
        user: 'h.martin',
        collection: 'vues',
        id: 'vue_00000002',
        action: 'create',
        avant: null,
        apres: vue('vue_00000002'),
      },
    ]);
    expect(await adapter.exists(`${DOSSIER}/_journal/2026-10.ndjson`)).toBe(true);
    expect(await adapter.exists(`${DOSSIER}/_locks/vues.lock`)).toBe(false);
  });

  it('suppression journalisée avec l’objet avant ; action import/restore et motif respectés', async () => {
    const adapter = dossierAvecVues([vue('vue_00000001'), vue('vue_00000002')]);
    const d = depot(adapter, HUGO);
    await d.mutate('vues', (f) => ({ ...f, records: f.records.filter((v) => v.id !== 'vue_00000002') }));
    await d.mutate('vues', ajouterVue(vue('vue_00000003')), { action: 'import', motif: 'Import Excel' });
    const { lignes } = await d.journal('vues').lire();
    expect(lignes.map((l) => [l.id, l.action, l.motif])).toEqual([
      ['vue_00000002', 'delete', undefined],
      ['vue_00000003', 'import', 'Import Excel'],
    ]);
    expect(lignes[0]?.avant).toEqual(vue('vue_00000002'));
    expect(lignes[0]?.apres).toBeNull();
  });

  it('une mutation sans effet n’écrit rien', async () => {
    const adapter = dossierAvecVues();
    const d = depot(adapter, HUGO);
    const r = await d.mutate('vues', (f) => f);
    expect(r).toMatchObject({ ecrit: false, version: 1, changements: [] });
    expect(await d.copies('vues')).toEqual([]);
    expect((await lireJson(adapter, VUES)) as { version: number }).toMatchObject({ version: 1 });
  });

  it('création du fichier s’il est absent (pas de copie)', async () => {
    const adapter = new MemoryAdapter();
    const d = depot(adapter, HUGO);
    const r = await d.mutate('vues', ajouterVue(vue('vue_00000001')));
    expect(r.version).toBe(1);
    expect(await d.copies('vues')).toEqual([]);
    expect(await lireJson(adapter, VUES)).toMatchObject({ collection: 'vues', version: 1 });
  });

  it('une mutation produisant des données invalides est refusée sans écrire', async () => {
    const adapter = dossierAvecVues();
    const d = depot(adapter, HUGO);
    const invalide = { ...vue('vue_00000002'), ecran: '' } as VueEnregistree;
    await expect(d.mutate('vues', ajouterVue(invalide))).rejects.toBeInstanceOf(DonneesInvalidesError);
    expect(await lireJson(adapter, VUES)).toMatchObject({ version: 1 });
    expect(await adapter.exists(`${DOSSIER}/_locks/vues.lock`)).toBe(false);
  });

  it('les écritures successives d’un même onglet sont sérialisées', async () => {
    const adapter = dossierAvecVues([]);
    const d = depot(adapter, HUGO);
    const resultats = await Promise.all([1, 2, 3, 4].map((i) => d.mutate('vues', ajouterVue(vue(`vue_0000000${i}`)))));
    expect(resultats.map((r) => r.version)).toEqual([2, 3, 4, 5]);
    expect(((await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>).records).toHaveLength(4);
  });

  it('rotation : 50 copies conservées par collection', async () => {
    const adapter = dossierAvecVues([]);
    const d = depot(adapter, HUGO);
    for (let i = 0; i < 53; i++) {
      await d.mutate('vues', ajouterVue(vue(`vue_${String(i).padStart(8, '0')}`)));
      vi.setSystemTime(Date.now() + 1_000);
    }
    const copies = await d.copies('vues');
    expect(copies).toHaveLength(50);
    expect(copies[0]?.nom).toBe('20261020-080052.json');
    expect(copies[49]?.nom).toBe('20261020-080003.json');
  });
});

describe('Depot : concurrence', () => {
  it('deux sessions ajoutent chacune un enregistrement en même temps : les deux sont conservés', async () => {
    const adapter = dossierAvecVues([]);
    const hugo = depot(adapter, HUGO);
    const camille = depot(adapter, CAMILLE);
    await hugo.load('vues');
    await camille.load('vues');
    const deux = Promise.all([
      hugo.mutate('vues', ajouterVue(vue('vue_hugo0001'))),
      camille.mutate('vues', ajouterVue(vue('vue_cami0001'))),
    ]);
    await vi.advanceTimersByTimeAsync(2_000);
    const [rh, rc] = await deux;
    expect([rh.version, rc.version].sort()).toEqual([2, 3]);
    const final = (await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>;
    expect(final.version).toBe(3);
    expect(final.records.map((v) => v.id).sort()).toEqual(['vue_cami0001', 'vue_hugo0001']);
    const { lignes } = await hugo.journal('vues').lire();
    expect(lignes.map((l) => l.user).sort()).toEqual(['c.roy', 'h.martin']);
    expect(await hugo.copies('vues')).toHaveLength(2);
  });

  it('conflit de version détecté avant écriture : la mutation est rejouée sur la donnée fraîche', async () => {
    const adapter = new AdapterConcurrent(VUES, 1, dossierAvecVues([]));
    const d = depot(adapter, HUGO);
    const r = await d.mutate('vues', ajouterVue(vue('vue_hugo0001')));
    expect(r.tentatives).toBe(2);
    expect(r.version).toBe(3);
    const final = (await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>;
    expect(final.records.map((v) => v.id)).toEqual(['vue_ext00001', 'vue_hugo0001']);
  });

  it('après 3 conflits successifs : ConflitVersionError et rien n’est écrit par cette session', async () => {
    const adapter = new AdapterConcurrent(VUES, 10, dossierAvecVues([]));
    const d = depot(adapter, HUGO);
    const erreur = await d.mutate('vues', ajouterVue(vue('vue_hugo0001'))).catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(ConflitVersionError);
    expect((erreur as Error).message).toContain('vues.json a été modifié par un autre poste');
    const final = (await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>;
    expect(final.records.map((v) => v.id)).not.toContain('vue_hugo0001');
    expect(await adapter.exists(`${DOSSIER}/_locks/vues.lock`)).toBe(false);
  });

  it('verrou détenu par un autre poste : erreur explicite après 5 s et événement verrou-occupe', async () => {
    const adapter = dossierAvecVues();
    const camille = depot(adapter, CAMILLE);
    await adapter.writeText(
      `${DOSSIER}/_locks/vues.lock`,
      JSON.stringify({
        user: 'h.martin',
        nom: 'Hugo M.',
        poste: 'PC-0423',
        session: 's_hugo0001',
        since: '2026-10-20T07:56:00.000Z',
        expiresAt: '2026-10-20T08:10:00.000Z',
      }),
    );
    const evenements: EvenementDepot[] = [];
    camille.on((e) => evenements.push(e));
    const resultat = camille.mutate('vues', ajouterVue(vue('vue_cami0001'))).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(6_000);
    const erreur = await resultat;
    expect(erreur).toBeInstanceOf(VerrouOccupeError);
    expect((erreur as Error).message).toBe(
      'vues.json est verrouillé par Hugo M. (PC-0423) depuis 4 min. Réessayez dans quelques secondes.',
    );
    expect(evenements.some((e) => e.type === 'verrou-attente')).toBe(true);
    expect(evenements.some((e) => e.type === 'verrou-occupe')).toBe(true);

    await camille.forceUnlock('vues', 'Hugo absent');
    const r = await camille.mutate('vues', ajouterVue(vue('vue_cami0001')));
    expect(r.ecrit).toBe(true);
    const { lignes } = await camille.journal('vues').lire({ action: 'unlock' });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ user: 'c.roy', id: 'vues.json', motif: 'Hugo absent' });
  });
});

describe('Depot : restauration de la dernière copie', () => {
  it('fichier corrompu : propose et restaure la dernière copie valide, le fichier corrompu est conservé', async () => {
    const adapter = dossierAvecVues();
    const d = depot(adapter, HUGO);
    await d.mutate('vues', ajouterVue(vue('vue_00000002')));
    vi.setSystemTime(T0 + 60_000);
    const casse = fichierVues([vue('vue_00000001')], 2).slice(0, 40);
    await adapter.writeText(VUES, casse);
    await expect(d.load('vues', { recharger: true })).rejects.toBeInstanceOf(FichierInvalideError);

    const proposee = await d.derniereCopieValide('vues');
    expect(proposee?.nom).toBe('20261020-080000.json');
    vi.setSystemTime(T0 + 120_000);
    const restauree = await d.restaurerDerniereCopie('vues');
    expect(restauree.nom).toBe('20261020-080000.json');

    const final = (await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>;
    expect(final.version).toBe(3);
    expect(final.records.map((v) => v.id)).toEqual(['vue_00000001']);
    expect(d.erreur('vues')).toBeNull();
    const copies = await d.copies('vues');
    expect(copies[0]?.nom).toBe('20261020-080200.json');
    expect((await adapter.readText(copies[0]?.chemin ?? ''))?.text).toBe(casse);
    const { lignes } = await d.journal('vues').lire({ action: 'restore' });
    expect(lignes[0]).toMatchObject({ id: 'vues.json', apres: { copie: '20261020-080000.json' } });
    expect(lignes.some((l) => l.id === 'vue_00000002' && l.apres === null)).toBe(true);
  });

  it('sans copie valide : message clair', async () => {
    const adapter = new MemoryAdapter();
    await adapter.writeText(VUES, 'cassé');
    await expect(depot(adapter, HUGO).restaurerDerniereCopie('vues')).rejects.toThrow('Aucune copie valide de vues.json');
  });
});

describe('Depot : détection des changements externes', () => {
  it('détecte une écriture d’un autre poste et recharge le cache', async () => {
    const adapter = dossierAvecVues();
    const hugo = depot(adapter, HUGO);
    const camille = depot(adapter, CAMILLE);
    await hugo.load('vues');
    expect(await hugo.verifierChangements()).toEqual([]);
    vi.setSystemTime(T0 + 5_000);
    await camille.mutate('vues', ajouterVue(vue('vue_cami0001')));
    const evenements: EvenementDepot[] = [];
    hugo.on((e) => evenements.push(e));
    const changements = await hugo.verifierChangements();
    expect(changements).toEqual([
      {
        cle: 'vues',
        ancienneVersion: 1,
        version: 2,
        ancienUpdatedAt: '2026-10-19T08:00:00.000Z',
        updatedAt: '2026-10-20T08:00:05.000Z',
        updatedBy: 'c.roy',
      },
    ]);
    expect(hugo.enCache('vues')?.records).toHaveLength(2);
    expect(evenements.map((e) => e.type)).toContain('externe');
    expect(await hugo.verifierChangements()).toEqual([]);
  });

  it('ses propres écritures ne sont pas signalées comme externes', async () => {
    const adapter = dossierAvecVues();
    const hugo = depot(adapter, HUGO);
    await hugo.mutate('vues', ajouterVue(vue('vue_00000002')));
    expect(await hugo.verifierChangements()).toEqual([]);
  });

  it('fichier corrompu par un autre poste : signalé une seule fois, puis rechargé une fois réparé', async () => {
    const adapter = dossierAvecVues();
    const hugo = depot(adapter, HUGO);
    await hugo.load('vues');
    const evenements: EvenementDepot[] = [];
    hugo.on((e) => evenements.push(e));
    await adapter.writeText(VUES, '{');
    await hugo.verifierChangements();
    await hugo.verifierChangements();
    expect(evenements.filter((e) => e.type === 'invalide')).toHaveLength(1);
    await adapter.writeText(VUES, fichierVues([vue('vue_00000001'), vue('vue_00000002')], 2));
    const changements = await hugo.verifierChangements();
    expect(changements.map((c) => c.version)).toEqual([2]);
    expect(hugo.erreur('vues')).toBeNull();
  });
});
