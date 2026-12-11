/** Schéma Zod et déclaration de la collection `personnes` (noyau partagé). */
import { z } from 'zod';
import demoPersonnes from '@/demo/personnes.json';
import { definirCollection } from '@core/domain/collections';
import { conforme, listeTextes, texte, texteNullable } from '@core/domain/schemas';
import type { Personne } from '../domain/types';

declare module '@core/domain/types' {
  interface RecordsParCollection {
    personnes: Personne;
  }
}

export const personneSchema = conforme<Personne>()(
  z
    .object({
      id: texte,
      nom: texte,
      prenom: z.string(),
      initiales: z.string(),
      couleur: z.string(),
      societe: texteNullable,
      fonction: texteNullable,
      entite: texteNullable,
      email: texteNullable,
      alias: listeTextes,
    })
    .passthrough(),
);

export const COLLECTIONS_ANNUAIRE = [
  definirCollection({
    nom: 'personnes',
    fichier: 'personnes.json',
    niveau: 'projet',
    cle: 'id',
    ordre: 10,
    schema: personneSchema,
    demo: () => demoPersonnes,
  }),
];
