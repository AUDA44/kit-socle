/**
 * Paramètres de l'application, fixés au cadrage : rôles, sections du menu, mot qui désigne un « projet ».
 *
 * Ce fichier appartient à l'application : la mise à jour du kit ne le modifie jamais. Le socle le lit au démarrage et
 * refuse de démarrer s'il est incohérent (`verifierParametres`). Les valeurs ci-dessous sont celles du kit par défaut.
 */

/** Un rôle : code stocké dans les comptes (jamais renommé une fois en service), libellé affiché, autres noms acceptés à l'import. */
export interface DefinitionRole {
  readonly code: string;
  readonly libelle: string;
  /** Autres façons de l'écrire dans un fichier de comptes importé (en minuscules). */
  readonly alias?: readonly string[];
  /** Peut forcer un verrou, restaurer une copie et modifier les listes de valeurs (l'administrateur le peut toujours). */
  readonly gereLesDonnees?: boolean;
  /** Voit l'écran Administration en lecture (l'administrateur le voit toujours). */
  readonly voitAdministration?: boolean;
  /** Aucun droit de responsable : ne modifie jamais un objet au seul titre de la personne liée au compte (ex. lecteur). */
  readonly sansDroitDeResponsable?: boolean;
}

/** Rôles, du plus large au plus restreint. `admin` est obligatoire. */
export const ROLES_APPLICATION = [
  { code: 'admin', libelle: 'Administrateur', alias: ['administrateur'] },
  {
    code: 'gestionnaire',
    libelle: 'Gestionnaire',
    alias: ['chef_projet', 'chef projet', 'chef de projet', 'responsable'],
    gereLesDonnees: true,
    voitAdministration: true,
  },
  { code: 'contributeur', libelle: 'Contributeur', alias: ['equipe', 'équipe', 'recetteur'], voitAdministration: true },
  // Valide les critères qualité (module Qualité, v21) ; aucun droit d'écriture sur les données des projets. Retirable.
  { code: 'qualite', libelle: 'Qualité', sansDroitDeResponsable: true },
  { code: 'lecteur', libelle: 'Lecteur', voitAdministration: true, sansDroitDeResponsable: true },
] as const satisfies readonly DefinitionRole[];

/** Rôle donné quand rien n'est précisé (import de comptes) : le plus restreint en général. */
export const ROLE_PAR_DEFAUT = 'lecteur' satisfies (typeof ROLES_APPLICATION)[number]['code'];

/** Anciens codes de rôle encore présents dans des fichiers de comptes, relus vers un code actuel. */
export const ANCIENS_CODES_ROLES: Readonly<Record<string, (typeof ROLES_APPLICATION)[number]['code']>> = {
  chef_projet: 'gestionnaire',
  equipe: 'contributeur',
  recetteur: 'contributeur',
};

/** Sections du menu latéral, dans l'ordre d'affichage. « Accueil » et « Données » sont utilisées par le socle. */
export const SECTIONS_MENU = ['Accueil', 'Métier', 'Données'] as const;

/**
 * Mot qui désigne un « projet » du socle (l'espace de données dont un compte a les droits), dans le sélecteur du menu
 * et l'administration. Ex. pour une agence : `{ singulier: 'espace', pluriel: 'espaces', feminin: false }`.
 */
export const MOT_PROJET = { singulier: 'projet', pluriel: 'projets', feminin: false } as const;
