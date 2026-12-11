/**
 * Catalogue des collections à `records` (fichier, niveau, clé, schéma), alimenté par le registre des modules
 * (`installerRegistre`) : chaque module déclare les collections qu'il possède, le socle déclare les siennes.
 * Le dépôt, l'initialisation et les instantanés lisent ce catalogue au lieu d'une liste figée.
 */
import { z } from 'zod';
import { collectionSchema } from './schemas';
import type { FichierCollection, NomCollection, RecordsParCollection } from './types';

export type SchemaFichier<K extends NomCollection> = z.ZodType<FichierCollection<RecordsParCollection[K]>, unknown>;

export interface DefinitionCollection<K extends NomCollection> {
  nom: K;
  /** Chemin du fichier, relatif à la racine (`racine`) ou au dossier du projet (`projet`). */
  fichier: string;
  niveau: 'racine' | 'projet';
  /** Champ clé (identifiant stable) des objets. */
  cle: keyof RecordsParCollection[K] & string;
  /** Ordre de création et d'affichage des fichiers (instantanés, initialisation). */
  ordre: number;
  /** Schéma d'un objet de la collection. */
  schema: z.ZodType<RecordsParCollection[K], unknown>;
  /** Jeu de démonstration (objets bruts, src/demo/<fichier>), validé par le schéma au chargement du mode démo. */
  demo?: () => readonly unknown[];
}

/** Définition d'une collection quelconque (union discriminée par `nom`). */
export type CollectionDeclaree = { [K in NomCollection]: DefinitionCollection<K> }[NomCollection];

/** Aide au typage : `cle` et `schema` sont vérifiés contre le type de la collection. */
export function definirCollection<K extends NomCollection>(definition: DefinitionCollection<K>): DefinitionCollection<K> {
  return definition;
}

/** Schéma de fichier de chaque collection enregistrée. */
export const SCHEMAS_COLLECTIONS = {} as { [K in NomCollection]: SchemaFichier<K> };

/** Champ clé (identifiant stable) des objets de chaque collection enregistrée. */
export const CLES_COLLECTIONS = {} as { [K in NomCollection]: keyof RecordsParCollection[K] & string };

/** Chemin de chaque collection enregistrée, relatif à la racine (racine) ou au dossier du projet (projet). */
export const FICHIERS_COLLECTIONS = {} as { [K in NomCollection]: { niveau: 'racine' | 'projet'; chemin: string } };

/** Fichiers JSON de données d'un projet (contenu d'un instantané). */
export const FICHIERS_PROJET: string[] = [];

/** Définitions enregistrées, dans l'ordre. */
const definitions: CollectionDeclaree[] = [];

function viderObjet(objet: object): void {
  for (const cle of Object.keys(objet)) Reflect.deleteProperty(objet, cle);
}

function enregistrer(d: CollectionDeclaree): void {
  (SCHEMAS_COLLECTIONS as Record<string, z.ZodTypeAny>)[d.nom] = collectionSchema(d.schema, d.nom);
  (CLES_COLLECTIONS as Record<string, string>)[d.nom] = d.cle;
  (FICHIERS_COLLECTIONS as Record<string, { niveau: 'racine' | 'projet'; chemin: string }>)[d.nom] = {
    niveau: d.niveau,
    chemin: d.fichier,
  };
}

/** Remplace le contenu du catalogue (appelé par `installerRegistre`). */
export function enregistrerCollections(liste: readonly CollectionDeclaree[]): void {
  const noms = new Set<string>();
  for (const d of liste) {
    if (noms.has(d.nom)) throw new Error(`Collection « ${d.nom} » déclarée deux fois.`);
    noms.add(d.nom);
  }
  const triees = [...liste].sort((a, b) => a.ordre - b.ordre);
  viderObjet(SCHEMAS_COLLECTIONS);
  viderObjet(CLES_COLLECTIONS);
  viderObjet(FICHIERS_COLLECTIONS);
  definitions.splice(0, definitions.length, ...triees);
  for (const d of triees) enregistrer(d);
  FICHIERS_PROJET.splice(0, FICHIERS_PROJET.length, 'projet.json', ...triees.filter((d) => d.niveau === 'projet').map((d) => d.fichier));
}

/** Collections enregistrées, dans l'ordre. */
export function collectionsEnregistrees(): readonly CollectionDeclaree[] {
  return definitions;
}

/** Vrai si la collection est déclarée par un module actif (ou par le socle). */
export function collectionEnregistree(nom: string): nom is NomCollection {
  return definitions.some((d) => d.nom === nom);
}
