/**
 * Nom affiché de l'application (écrans d'accueil, titre de l'onglet, messages).
 * À renommer au cadrage, avec le champ « appFile » de package.json (nom du fichier HTML livré).
 */
export const NOM_APPLICATION = 'Application';

/** Sous-titre sous le nom (menu, écran de connexion) et phrase d'accroche de l'écran de connexion : à adapter au cadrage. */
export const SOUS_TITRE_APPLICATION = 'Espace de travail';
export const ACCROCHE_APPLICATION = 'Vos données de travail, partagées et à jour, au même endroit.';

/** Nom du fichier HTML livré dans le dossier partagé. */
export const FICHIER_APPLICATION = `${NOM_APPLICATION}.html`;

/**
 * Maquette du cadrage express : vrai tant que l'application n'est qu'une maquette (écrans et données de démonstration,
 * règles métier non codées). Un bandeau le rappelle sur chaque écran. Passé à faux par l'agent quand l'utilisateur
 * valide la maquette et que la construction normale commence.
 */
export const MAQUETTE: boolean = false;
