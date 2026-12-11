/**
 * Paramètres partagés d'un projet (`projet.json`) : des listes de valeurs que l'administrateur peut modifier
 * (Administration › Données › Listes du projet) et les réglages de l'import Excel.
 * Chaque module décide des listes qu'il lit (`listeDuProjet`) et de leurs valeurs par défaut.
 */
import type { EnteteFichier } from '@core/domain/types';

/** Listes de valeurs du projet, par nom (`{ "categories": ["Matériel", "Logiciel"] }`). */
export type ListesProjet = Readonly<Record<string, readonly string[]>>;

export interface ParametresProjet {
  /** Modèles de correspondance de colonnes validés à l'import, par classeur (réimports). */
  modelesImport: Record<string, unknown>;
  /** Listes modifiées dans l'application : un import propose alors de les compléter plutôt que de les remplacer. */
  listesModifiees?: boolean;
}

/** Fichier `projet.json` : en-tête + listes + paramètres (pas de `records`). */
export interface FichierProjet extends EnteteFichier {
  listes: Record<string, string[]>;
  parametres: ParametresProjet;
}
