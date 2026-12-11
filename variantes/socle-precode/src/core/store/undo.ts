/**
 * Annuler / rétablir (Ctrl+Z / Ctrl+Y, toast « Annuler ») : pile de modifications décrites par des données
 * (collection, objet avant / après), rejouées sur le dépôt branché au moment de l'annulation. La pile vit hors
 * de React : elle survit au rechargement d'un écran et au remplacement du dépôt (même projet).
 */
import type { NomCollection } from '@core/domain/types';
import { CLES_COLLECTIONS } from '@core/domain/collections';
import { ErreurStockage } from '@core/storage/errors';
import { egal } from '@core/storage/journal';
import type { Mutation } from '@core/storage/repository';
import { storeRacine } from './store';
import { depotActif } from './useApp';

export type ObjetJson = Record<string, unknown>;

/** Modification d'un objet : `avant` null = création, `apres` null = suppression. */
export interface Operation {
  collection: NomCollection;
  id: string;
  avant: ObjetJson | null;
  apres: ObjetJson | null;
}

export interface EntreeAnnulation {
  /** Libellé affiché (« Ticket ANO-031 modifié »). */
  libelle: string;
  operations: readonly Operation[];
}

export interface EtatAnnulation {
  annulables: number;
  retablissables: number;
  /** Libellé de la prochaine annulation. */
  prochaine: string | null;
}

/** Profondeur maximale de la pile. */
export const ANNULATIONS_MAX = 50;

const pileAnnuler: EntreeAnnulation[] = [];
const pileRetablir: EntreeAnnulation[] = [];
const tranche = storeRacine.enregistrerSlice<EtatAnnulation>('annulation', {
  annulables: 0,
  retablissables: 0,
  prochaine: null,
});
const ecouteurs = new Set<(entree: EntreeAnnulation) => void>();
let file: Promise<unknown> = Promise.resolve();

function publier(): void {
  tranche.modifier(() => ({
    annulables: pileAnnuler.length,
    retablissables: pileRetablir.length,
    prochaine: pileAnnuler[pileAnnuler.length - 1]?.libelle ?? null,
  }));
}

/** État de la pile (lecture). */
export function etatAnnulation(): EtatAnnulation {
  return tranche.lire();
}

/** Prévient à chaque nouvelle modification annulable (toast « Annuler ») ; renvoie le désabonnement. */
export function surEnregistrement(ecouteur: (entree: EntreeAnnulation) => void): () => void {
  ecouteurs.add(ecouteur);
  return () => ecouteurs.delete(ecouteur);
}

/** Empile une modification ; vide la pile « rétablir ». */
export function enregistrerAnnulation(entree: EntreeAnnulation): void {
  if (entree.operations.length === 0) return;
  pileAnnuler.push(entree);
  if (pileAnnuler.length > ANNULATIONS_MAX) pileAnnuler.shift();
  pileRetablir.length = 0;
  publier();
  for (const e of ecouteurs) e(entree);
}

/** Vide les deux piles (changement de projet, déconnexion, tests). */
export function viderAnnulation(): void {
  pileAnnuler.length = 0;
  pileRetablir.length = 0;
  publier();
}

const cleDe = (collection: NomCollection, objet: ObjetJson): string => String(objet[CLES_COLLECTIONS[collection]]);

/**
 * Passe l'objet de l'état `de` à l'état `vers` sur la donnée courante : seuls les champs modifiés entre les deux
 * sont réécrits, pour préserver les changements faits entre-temps sur d'autres champs.
 */
export function appliquerTransition(
  records: readonly ObjetJson[],
  op: Operation,
  de: ObjetJson | null,
  vers: ObjetJson | null,
): ObjetJson[] {
  const index = records.findIndex((r) => cleDe(op.collection, r) === op.id);
  if (vers === null) {
    if (index < 0) return [...records];
    return records.filter((_, i) => i !== index);
  }
  if (de === null || index < 0) {
    if (index >= 0) throw new ErreurStockage(`Impossible : l'objet ${op.id} existe déjà.`);
    return [...records, structuredClone(vers)];
  }
  const courant = records[index] as ObjetJson;
  const suivant: ObjetJson = { ...courant };
  for (const champ of new Set([...Object.keys(de), ...Object.keys(vers)])) {
    if (egal(de[champ], vers[champ])) continue;
    if (vers[champ] === undefined) Reflect.deleteProperty(suivant, champ);
    else suivant[champ] = structuredClone(vers[champ]);
  }
  return records.map((r, i) => (i === index ? suivant : r));
}

async function rejouer(entree: EntreeAnnulation, sens: 'annuler' | 'retablir'): Promise<void> {
  const depot = depotActif();
  const operations = sens === 'annuler' ? [...entree.operations].reverse() : entree.operations;
  for (let index = 0; index < operations.length;) {
    const collection = operations[index]!.collection;
    const groupe: Operation[] = [];
    while (index < operations.length && operations[index]!.collection === collection) groupe.push(operations[index++]!);
    const mutation = ((d: { records: ObjetJson[] }) => ({
      ...d,
      records: groupe.reduce((records, op) => {
        const [de, vers] = sens === 'annuler' ? [op.apres, op.avant] : [op.avant, op.apres];
        return appliquerTransition(records, op, de, vers);
      }, d.records),
    })) as unknown as Mutation<typeof collection>;
    await depot.mutate(collection, mutation, {
      motif: sens === 'annuler' ? `Annulation : ${entree.libelle}` : `Rétablissement : ${entree.libelle}`,
    });
  }
}

function enFile<T>(fn: () => Promise<T>): Promise<T> {
  const suivant = file.then(fn, fn);
  file = suivant.catch(() => undefined);
  return suivant;
}

/** Annule la dernière modification ; renvoie l'entrée annulée (`null` : rien à annuler). */
export function annuler(): Promise<EntreeAnnulation | null> {
  return enFile(async () => {
    const entree = pileAnnuler.pop();
    if (!entree) return null;
    try {
      await rejouer(entree, 'annuler');
    } catch (e) {
      pileAnnuler.push(entree);
      publier();
      throw e;
    }
    pileRetablir.push(entree);
    publier();
    return entree;
  });
}

/** Rétablit la dernière modification annulée ; renvoie l'entrée rétablie (`null` : rien à rétablir). */
export function retablir(): Promise<EntreeAnnulation | null> {
  return enFile(async () => {
    const entree = pileRetablir.pop();
    if (!entree) return null;
    try {
      await rejouer(entree, 'retablir');
    } catch (e) {
      pileRetablir.push(entree);
      publier();
      throw e;
    }
    pileAnnuler.push(entree);
    publier();
    return entree;
  });
}
