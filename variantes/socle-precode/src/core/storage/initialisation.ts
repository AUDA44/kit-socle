import { dossierProjet, nouveauProjet, type SaisieProjet } from '@core/domain/projets';
import { collectionVide, fichierProjetInitial } from '@core/projet/domain/projet';
import { collectionsEnregistrees } from '@core/domain/collections';
import { joindreChemin, serialiserJson, type StorageAdapter } from './adapter';
import { ErreurStockage } from './errors';

/** Fichier dont la présence indique un dossier de l’application initialisé. */
export const FICHIER_PROJETS = 'projets.json';
export const FICHIER_UTILISATEURS = '_admin/users.json';

/** Auteur des fichiers créés à l'initialisation (aucun compte n'existe encore). */
export const AUTEUR_INITIALISATION = 'installation';

export type EtatDossier = 'vide' | 'initialise';

/** Un dossier est « vide » pour l’application tant qu'il n'a pas de `projets.json` (il peut contenir l’application.html). */
export async function etatDossier(adapter: StorageAdapter): Promise<EtatDossier> {
  return (await adapter.exists(FICHIER_PROJETS)) ? 'initialise' : 'vide';
}

export class DossierDejaInitialiseError extends ErreurStockage {
  constructor() {
    super('Ce dossier contient déjà un fichier projets.json : il est déjà initialisé.');
  }
}

/**
 * Initialise un dossier de l’application vide : fichiers du premier projet (référentiels par défaut, collections vides),
 * `_admin/users.json` vide (le premier compte est créé ensuite) puis `projets.json` en dernier — un dossier
 * interrompu en cours de route reste « vide » et l'assistant peut être relancé. Aucun fichier existant n'est écrasé.
 * Renvoie les chemins créés.
 */
export async function initialiserDossier(adapter: StorageAdapter, saisie: SaisieProjet, horodatage: string): Promise<string[]> {
  if ((await etatDossier(adapter)) === 'initialise') throw new DossierDejaInitialiseError();
  const auteur = AUTEUR_INITIALISATION;
  const dossier = dossierProjet(saisie.code);
  const aCreer: [chemin: string, contenu: unknown][] = [[joindreChemin(dossier, 'projet.json'), fichierProjetInitial(horodatage, auteur)]];
  for (const c of collectionsEnregistrees()) {
    if (c.niveau === 'projet') aCreer.push([joindreChemin(dossier, c.fichier), collectionVide(c.nom, horodatage, auteur)]);
  }
  aCreer.push([FICHIER_UTILISATEURS, collectionVide('users', horodatage, auteur)]);
  aCreer.push([FICHIER_PROJETS, { ...collectionVide('projets', horodatage, auteur), version: 1, records: [nouveauProjet(saisie)] }]);

  const crees: string[] = [];
  for (const [chemin, contenu] of aCreer) {
    if (await adapter.createIfAbsent(chemin, serialiserJson(contenu))) crees.push(chemin);
  }
  return crees;
}
