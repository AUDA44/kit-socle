// Seuil d'affichage unique (v24.2), défini ici seulement : la configuration Tailwind en tire l'écran `bureau` (utilisé par
// src/styles/socle.css avec `@media screen(bureau)` et par les classes `bureau:`), et la coquille (Shell) l'interroge par
// `useEcranLarge`. Sans dépendance : la configuration Tailwind importe ce fichier.

/** À partir de cette largeur (px) : menu latéral. En dessous (téléphone, tablette) : barre d'en-tête et menu en tiroir. */
export const SEUIL_BUREAU_PX = 1024;

/** Requête média du seuil, pour `window.matchMedia`. */
export const REQUETE_BUREAU = `(min-width: ${SEUIL_BUREAU_PX}px)`;
