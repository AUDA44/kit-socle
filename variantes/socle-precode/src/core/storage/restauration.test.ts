import '@/testRegistre';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { FichierCollection, LigneJournal } from '@core/domain/types';
import type { VueEnregistree } from '@core/vues/domain/types';
import { depuisOctets } from './adapter';
import { AucunInstantaneError, ErreurStockage, InstantaneCorrompuError } from './errors';
import type { MemoryAdapter } from './memoryAdapter';
import {
  appliquerLigne,
  comparerInstantane,
  fichierDansInstantane,
  rejouer,
  restaurerFichier,
  restaurerObjet,
  restaurerProjet,
  valeurALaDate,
} from './restauration';
import { Instantanes } from './snapshots';
import { depot, DOSSIER, dossierAvecVues, HUGO, lireJson, T0, vue } from './testOutils';

const HEURE = 3_600_000;
const VUES = `${DOSSIER}/vues.json`;
const iso = (ms: number) => new Date(ms).toISOString();

function contexte(adapter: MemoryAdapter = dossierAvecVues([vue('vue_00000001', 'A')])) {
  const h = { t: T0 };
  const d = depot(adapter, HUGO, { horloge: () => h.t });
  const inst = new Instantanes(d, { secondaire: null });
  return { adapter, h, d, inst };
}

const renommer = (id: string, nom: string) => (f: FichierCollection<VueEnregistree>) => ({
  ...f,
  records: f.records.map((v) => (v.id === id ? { ...v, nom } : v)),
});
const ajouter = (v: VueEnregistree) => (f: FichierCollection<VueEnregistree>) => ({ ...f, records: [...f.records, v] });
const retirer = (id: string) => (f: FichierCollection<VueEnregistree>) => ({ ...f, records: f.records.filter((v) => v.id !== id) });

async function vuesSurDisque(adapter: MemoryAdapter): Promise<FichierCollection<VueEnregistree>> {
  return (await lireJson(adapter, VUES)) as FichierCollection<VueEnregistree>;
}

/** Instantané à T0, puis : T0+1h v1 → « B », T0+2h ajout de v2, T0+3h v1 → « C » et suppression de v2, T0+4h ajout de v3. */
async function historique() {
  const c = contexte();
  const { nom } = await c.inst.creer('quotidien');
  c.h.t = T0 + HEURE;
  await c.d.mutate('vues', renommer('vue_00000001', 'B'));
  c.h.t = T0 + 2 * HEURE;
  await c.d.mutate('vues', ajouter(vue('vue_00000002', 'Deux')));
  c.h.t = T0 + 3 * HEURE;
  await c.d.mutate('vues', renommer('vue_00000001', 'C'));
  await c.d.mutate('vues', retirer('vue_00000002'));
  c.h.t = T0 + 4 * HEURE;
  await c.d.mutate('vues', ajouter(vue('vue_00000003', 'Trois')));
  c.h.t = T0 + 5 * HEURE;
  return { ...c, instantane: nom };
}

const ligne = (l: Partial<LigneJournal>): LigneJournal => ({
  ts: iso(T0),
  user: 'h.martin',
  collection: 'vues',
  id: 'vue_00000001',
  action: 'update',
  avant: null,
  apres: null,
  ...l,
});

describe('rejeu du journal (pur)', () => {
  it('création, modification partielle, suppression, déverrouillage ignoré', () => {
    const creation = ligne({ action: 'create', apres: { id: 'x', nom: 'A', note: 1 } });
    const modif = ligne({ ts: iso(T0 + 1000), avant: { nom: 'A', note: 1 }, apres: { nom: 'B', note: null } });
    const unlock = ligne({ ts: iso(T0 + 1500), action: 'unlock', avant: null, apres: null });
    const suppression = ligne({ ts: iso(T0 + 2000), action: 'delete', avant: { id: 'x', nom: 'B' }, apres: null });
    expect(appliquerLigne(null, creation)).toEqual({ id: 'x', nom: 'A', note: 1 });
    expect(rejouer(null, [modif, creation])).toEqual({ id: 'x', nom: 'B', note: null });
    expect(rejouer(null, [creation, modif, unlock])).toEqual({ id: 'x', nom: 'B', note: null });
    expect(rejouer(null, [creation, modif, suppression])).toBeNull();
    expect(rejouer(null, [modif])).toBeNull();
    const etat = { id: 'x', nom: 'A' };
    rejouer(etat, [modif]);
    expect(etat).toEqual({ id: 'x', nom: 'A' });
  });

  it('les fichiers de la racine ne sont pas dans les instantanés du projet', () => {
    expect(fichierDansInstantane('vues')).toBe('vues.json');
    expect(fichierDansInstantane('projet')).toBe('projet.json');
    expect(() => fichierDansInstantane('projets')).toThrow(ErreurStockage);
  });
});

describe('comparaison avec l’état actuel', () => {
  it('compte les objets créés, modifiés et supprimés depuis l’instantané', async () => {
    const { d, inst, instantane, adapter } = await historique();
    await adapter.writeText(`${DOSSIER}/Libre.json`, '{}');
    const { nom } = await inst.creer('manuel');
    const c1 = await comparerInstantane(d, inst, instantane);
    const vues = c1.fichiers.find((f) => f.cle === 'vues');
    expect(vues).toMatchObject({
      fichier: 'vues.json',
      crees: ['vue_00000003'],
      modifies: ['vue_00000001'],
      supprimes: [],
      illisible: null,
    });
    expect(c1.totaux).toEqual({ crees: 1, modifies: 1, supprimes: 0 });
    expect(c1.date).toBe(iso(T0));

    await d.mutate('vues', retirer('vue_00000001'));
    const c2 = await comparerInstantane(d, inst, nom);
    expect(c2.totaux).toEqual({ crees: 0, modifies: 0, supprimes: 1 });
    expect(c2.nonGeres).toEqual(['Libre.json']);

    await adapter.writeText(VUES, '{ cassé');
    expect((await comparerInstantane(d, inst, nom)).fichiers.find((f) => f.cle === 'vues')?.illisible).toBe('actuel');
  });

  it('ne présente pas un fichier absent de l’instantané comme une version restaurable', async () => {
    const { d, inst, adapter } = contexte();
    const { nom } = await inst.creer('manuel');
    await adapter.writeText(`${DOSSIER}/personnes.json`, '{ cassé');
    expect((await comparerInstantane(d, inst, nom)).fichiers.find((f) => f.cle === 'personnes')?.illisible).toBe('instantane');
    await expect(restaurerFichier(d, inst, nom, 'personnes')).rejects.toThrow('personnes.json ne figure pas dans l’instantané');
  });
});

describe('restauration du projet ou d’un fichier', () => {
  it('prend un instantané « avant restauration » puis remet le fichier dans l’état de l’instantané, journalisé', async () => {
    const { d, inst, instantane, adapter } = await historique();
    const avantRestauration = await vuesSurDisque(adapter);

    const r = await restaurerProjet(d, inst, instantane);
    expect(r).toMatchObject({ instantane, restaures: ['vues.json'], ignores: [] });
    expect(r.avantRestauration).toBe('2026-10-20_1300_avant-restauration');

    const final = await vuesSurDisque(adapter);
    expect(final.records).toEqual([vue('vue_00000001', 'A')]);
    expect(final.version).toBeGreaterThan(avantRestauration.version);
    expect(d.enCache('vues')?.records).toEqual([vue('vue_00000001', 'A')]);

    // L'instantané de sécurité contient l'état d'avant la restauration.
    const sauvegarde = await inst.ouvrir(r.avantRestauration);
    expect(JSON.parse(sauvegarde.textes.get('vues.json') ?? '')).toEqual(avantRestauration);

    const { lignes } = await d.journal('vues').lire({ action: 'restore' });
    expect(lignes.find((l) => l.id === 'vues.json')).toMatchObject({ avant: null, apres: { instantane } });
    expect(lignes.find((l) => l.id === 'vue_00000003')).toMatchObject({ apres: null });
    expect(lignes.find((l) => l.id === 'vue_00000001')).toMatchObject({ apres: { nom: 'A' } });
  });

  it('restaure un fichier même s’il est illisible sur le disque', async () => {
    const { d, inst, instantane, adapter } = await historique();
    await adapter.writeText(VUES, '{ cassé');
    await restaurerFichier(d, inst, instantane, 'vues');
    expect((await vuesSurDisque(adapter)).records).toEqual([vue('vue_00000001', 'A')]);
    expect(d.erreur('vues')).toBeNull();
    await expect(restaurerFichier(d, inst, instantane, 'personnes')).rejects.toThrow('personnes.json ne figure pas dans l’instantané');
  });

  it('refuse un instantané endommagé sans rien écrire', async () => {
    const { d, inst, instantane, adapter } = await historique();
    const zip = await adapter.readBinary(`${inst.dossier}/${instantane}.zip`);
    if (!zip) throw new Error('zip absent');
    const contenu = unzipSync(zip);
    expect(depuisOctets(contenu['vues.json'] ?? new Uint8Array())).toContain('"A"');
    await adapter.writeBinary(`${inst.dossier}/${instantane}.zip`, zip.slice(0, zip.length - 30));
    const avant = await vuesSurDisque(adapter);
    const nbAvant = (await inst.lister()).length;

    await expect(restaurerProjet(d, inst, instantane)).rejects.toBeInstanceOf(InstantaneCorrompuError);
    expect(await vuesSurDisque(adapter)).toEqual(avant);
    expect(await inst.lister()).toHaveLength(nbAvant);
  });
});

describe('restauration d’un objet à une date', () => {
  it('reconstitue la valeur exacte à n’importe quelle date grâce au journal', async () => {
    const { d, inst } = await historique();
    const a = async (id: string, ms: number) => (await valeurALaDate(d, inst, 'vues', id, iso(ms))).valeur;
    expect(await a('vue_00000001', T0 + 30 * 60_000)).toEqual(vue('vue_00000001', 'A'));
    expect(await a('vue_00000001', T0 + 1.5 * HEURE)).toEqual(vue('vue_00000001', 'B'));
    expect(await a('vue_00000001', T0 + 3.5 * HEURE)).toEqual(vue('vue_00000001', 'C'));
    expect(await a('vue_00000002', T0 + HEURE)).toBeNull();
    expect(await a('vue_00000002', T0 + 2.5 * HEURE)).toEqual(vue('vue_00000002', 'Deux'));
    expect(await a('vue_00000002', T0 + 3.5 * HEURE)).toBeNull();
    const detail = await valeurALaDate(d, inst, 'vues', 'vue_00000001', iso(T0 + 1.5 * HEURE));
    expect(detail).toMatchObject({ instantane: '2026-10-20_0800_quotidien', dateInstantane: iso(T0), lignes: 1 });
  });

  it('remet l’objet dans son état (ou le recrée / le supprime) après un instantané de sécurité', async () => {
    const { d, inst, adapter } = await historique();
    const r = await restaurerObjet(d, inst, 'vues', 'vue_00000001', iso(T0 + 1.5 * HEURE));
    expect(r.valeur).toEqual(vue('vue_00000001', 'B'));
    expect(r.avantRestauration).toMatch(/_avant-restauration$/);
    const sauvegarde = await inst.ouvrir(r.avantRestauration);
    expect(sauvegarde.textes.get('vues.json')).toContain('"nom": "C"');

    await restaurerObjet(d, inst, 'vues', 'vue_00000002', iso(T0 + 2.5 * HEURE));
    await restaurerObjet(d, inst, 'vues', 'vue_00000003', iso(T0 + 2.5 * HEURE));
    expect((await vuesSurDisque(adapter)).records).toEqual([vue('vue_00000001', 'B'), vue('vue_00000002', 'Deux')]);

    const { lignes } = await d.journal('vues').lire({ action: 'restore' });
    expect(lignes.map((l) => l.id).sort()).toEqual(['vue_00000001', 'vue_00000002', 'vue_00000003']);
    expect(lignes.every((l) => l.motif?.startsWith('Restauration de '))).toBe(true);
  });

  it('aucun instantané antérieur à la date : erreur explicite', async () => {
    const { d, inst } = await historique();
    await expect(valeurALaDate(d, inst, 'vues', 'vue_00000001', iso(T0 - HEURE))).rejects.toBeInstanceOf(AucunInstantaneError);
    await expect(restaurerObjet(d, inst, 'vues', 'vue_00000001', iso(T0 - HEURE))).rejects.toThrow('Aucun instantané n’existe avant le');
  });
});
