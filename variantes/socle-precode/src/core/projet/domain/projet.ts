/**
 * Fichiers initiaux et lecture des listes du projet (`projet.json`).
 */
import { VERSION_SCHEMA } from '@core/domain/schemas';
import type { FichierCollection, NomCollection, OptionsProjet, RecordsParCollection } from '@core/domain/types';
import type { FichierProjet, ListesProjet } from './types';

/** Options d'un nouveau projet (calendrier et copie des instantanés). */
export function optionsProjetParDefaut(): OptionsProjet {
  return { pentecoteChomee: true, alsaceMoselle: false, copieSecondaire: null };
}

/** Fichier de collection vide (nouvelle collection ou nouveau projet). */
export function collectionVide<K extends NomCollection>(
  collection: K,
  horodatage: string,
  utilisateur: string,
): FichierCollection<RecordsParCollection[K]> {
  return { collection, schema: VERSION_SCHEMA, version: 0, updatedAt: horodatage, updatedBy: utilisateur, records: [] };
}

/** `projet.json` d'un nouveau projet : aucune liste (les modules appliquent leurs valeurs par défaut). */
export function fichierProjetInitial(horodatage: string, utilisateur: string): FichierProjet {
  return {
    collection: 'projet',
    schema: VERSION_SCHEMA,
    version: 0,
    updatedAt: horodatage,
    updatedBy: utilisateur,
    listes: {},
    parametres: { modelesImport: {} },
  };
}

const AUCUNE_LISTE: ListesProjet = Object.freeze({});

/** Listes du projet chargé (objet vide tant que `projet.json` n'est pas lu). */
export function listesDuFichier(fichier: Pick<FichierProjet, 'listes'> | null | undefined): ListesProjet {
  return fichier?.listes ?? AUCUNE_LISTE;
}

/**
 * Liste `cle` du projet, ou `defaut` quand l'administrateur ne l'a pas définie ou l'a laissée vide.
 * Les valeurs sont nettoyées (espaces autour, vides et doublons retirés).
 */
export function listeDuProjet(listes: ListesProjet, cle: string, defaut: readonly string[] = []): readonly string[] {
  const valeurs = listes[cle];
  if (!valeurs) return defaut;
  const propres = [...new Set(valeurs.map((v) => v.trim()).filter(Boolean))];
  return propres.length ? propres : defaut;
}
