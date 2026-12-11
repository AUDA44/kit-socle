/**
 * Migrations du format des fichiers JSON (champ `schema` de l'enveloppe).
 * `MIGRATIONS[n]` transforme un fichier du format n vers n + 1 ; schema 1 = format initial.
 * Une migration est une fonction pure ; le fichier migré est réécrit par le dépôt à la prochaine écriture.
 */
import { VERSION_SCHEMA } from '@core/domain/schemas';
import { NOM_APPLICATION } from '@core/app/marque';

export type DonneesFichier = Record<string, unknown>;
export type Migration = (fichier: DonneesFichier) => DonneesFichier;

/** Aucune migration pour l'instant : le format 1 est le format courant. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

/** Fichier écrit par une version plus récente de l’application : on refuse de le lire pour ne pas l'abîmer. */
export class SchemaTropRecentError extends Error {
  constructor(
    readonly fichier: string,
    readonly schema: number,
  ) {
    super(
      `${fichier} a été enregistré par une version plus récente de ${NOM_APPLICATION} (format ${schema}, format géré : ${VERSION_SCHEMA}). Utilisez la dernière version de ${NOM_APPLICATION}.html.`,
    );
    this.name = 'SchemaTropRecentError';
  }
}

export interface ResultatMigration {
  donnees: unknown;
  /** Format d'origine. */
  depuis: number;
  /** Vrai si au moins une migration a été appliquée. */
  migre: boolean;
}

const estObjet = (v: unknown): v is DonneesFichier => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Amène un fichier lu au format courant avant validation Zod.
 * Valeur non objet ou sans `schema` entier : renvoyée telle quelle (la validation signalera l'erreur).
 */
export function migrer(
  donnees: unknown,
  fichier: string,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  cible: number = VERSION_SCHEMA,
): ResultatMigration {
  if (!estObjet(donnees) || typeof donnees.schema !== 'number' || !Number.isInteger(donnees.schema)) {
    return { donnees, depuis: cible, migre: false };
  }
  const depuis = donnees.schema;
  if (depuis > cible) throw new SchemaTropRecentError(fichier, depuis);
  let courant: DonneesFichier = donnees;
  for (let n = depuis; n < cible; n++) {
    const migration = migrations[n];
    if (!migration) throw new Error(`Migration manquante du format ${n} vers ${n + 1} pour ${fichier}.`);
    courant = { ...migration(courant), schema: n + 1 };
  }
  return { donnees: courant, depuis, migre: depuis < cible };
}
