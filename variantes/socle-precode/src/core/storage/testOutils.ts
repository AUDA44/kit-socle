/**
 * Outils communs aux tests du dépôt : identités de sessions simulées, vues de test, dossier initialisé.
 */
import type { VueEnregistree } from '@core/vues/domain/types';
import { serialiserJson } from './adapter';
import type { Identite } from './identite';
import { MemoryAdapter } from './memoryAdapter';
import { Depot, type OptionsDepot } from './repository';

export const DOSSIER = 'projets/DEMO-2026';
export const T0 = Date.parse('2026-10-20T08:00:00.000Z');

export const HUGO: Identite = { user: 'h.martin', nom: 'Hugo M.', poste: 'PC-0423', session: 's_hugo0001' };
export const CAMILLE: Identite = { user: 'c.roy', nom: 'Camille R.', poste: 'PC-0101', session: 's_cami0001' };

export function vue(id: string, nom = `Vue ${id}`): VueEnregistree {
  return { id, nom, ecran: 'tickets', filtres: {}, partagee: false, auteur: 'h.martin' };
}

export function fichierVues(records: VueEnregistree[], version = 1): string {
  return serialiserJson({
    collection: 'vues',
    schema: 1,
    version,
    updatedAt: '2026-10-19T08:00:00.000Z',
    updatedBy: 'installation',
    records,
  });
}

/** Dossier en mémoire avec `vues.json` (version 1) contenant les vues données. */
export function dossierAvecVues(records: VueEnregistree[] = [vue('vue_00000001')]): MemoryAdapter {
  return new MemoryAdapter({ fichiers: { [`${DOSSIER}/vues.json`]: fichierVues(records) } });
}

export function depot(adapter: MemoryAdapter, identite: Identite, options: Partial<OptionsDepot> = {}): Depot {
  return new Depot({ adapter, dossierProjet: DOSSIER, identite, ...options });
}

export async function lireJson(adapter: MemoryAdapter, chemin: string): Promise<unknown> {
  const lu = await adapter.readText(chemin);
  if (!lu) throw new Error(`${chemin} absent`);
  return JSON.parse(lu.text) as unknown;
}
