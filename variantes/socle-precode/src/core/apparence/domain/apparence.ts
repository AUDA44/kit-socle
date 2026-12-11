/**
 * Apparence de l'application choisie par l'administrateur (S12) : un seul document `apparence` dans la collection
 * racine `parametres` (`_admin/parametres.json`). Fonctions pures, sans React ni stockage.
 */
import { PARAMETRES_APPARENCE_DEFAUT, parametresApparenceSchema, type ParametresApparence } from '@core/themes';

export const ID_DOCUMENT_APPARENCE = 'apparence';

/** Document enregistré : les paramètres, plus l'auteur et la date de la dernière modification. */
export interface DocumentApparence extends ParametresApparence {
  id: string;
  modifiePar?: string;
  modifieLe?: string;
}

/** Paramètres à appliquer d'après les documents de la collection (absent ou illisible : valeurs par défaut). */
export function apparenceDepuisDocuments(documents: readonly { id: string }[]): ParametresApparence {
  const doc = documents.find((d) => d.id === ID_DOCUMENT_APPARENCE);
  if (!doc) return PARAMETRES_APPARENCE_DEFAUT;
  const lu = parametresApparenceSchema.safeParse(doc);
  return lu.success ? lu.data : PARAMETRES_APPARENCE_DEFAUT;
}

/** Document à enregistrer (paramètres validés, auteur, date ISO). */
export function documentApparence(parametres: ParametresApparence, auteur: string, date: string): DocumentApparence {
  return { ...parametresApparenceSchema.parse(parametres), id: ID_DOCUMENT_APPARENCE, modifiePar: auteur, modifieLe: date };
}

/** Remplace (ou ajoute) le document d'apparence dans la liste, sans toucher aux autres paramètres. */
export function remplacerDocumentApparence<T extends { id: string }>(documents: readonly T[], doc: T): T[] {
  return [...documents.filter((d) => d.id !== ID_DOCUMENT_APPARENCE), doc];
}

/** Deux réglages identiques (pour savoir s'il reste des changements à appliquer). */
export function memeApparence(a: ParametresApparence, b: ParametresApparence): boolean {
  return JSON.stringify(parametresApparenceSchema.parse(a)) === JSON.stringify(parametresApparenceSchema.parse(b));
}
