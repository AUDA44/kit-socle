/** Schéma Zod et déclaration de la collection `vues` (filtres enregistrés, noyau partagé). */
import { z } from 'zod';
import demoVues from '@/demo/vues.json';
import { definirCollection } from '@core/domain/collections';
import { conforme, texte } from '@core/domain/schemas';
import type { VueEnregistree } from '../domain/types';

declare module '@core/domain/types' {
  interface RecordsParCollection {
    vues: VueEnregistree;
  }
}

export const vueEnregistreeSchema = conforme<VueEnregistree>()(
  z
    .object({
      id: texte,
      nom: texte,
      ecran: texte,
      filtres: z.record(z.string(), z.unknown()).prefault({}),
      partagee: z.boolean().prefault(false),
      auteur: texte,
    })
    .passthrough(),
);

export const COLLECTION_VUES = definirCollection({
  nom: 'vues',
  fichier: 'vues.json',
  niveau: 'projet',
  cle: 'id',
  ordre: 90,
  schema: vueEnregistreeSchema,
  demo: () => demoVues,
});
