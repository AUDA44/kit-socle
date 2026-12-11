/** Types du système de thèmes (séparés pour éviter un cycle avec le catalogue généré). */
/** Les deux modes d'affichage. Chaque thème est livré dans les deux. */
export type ModeAffichage = 'clair' | 'sombre';

export type Apercu = { fond: string; surface: string; bordure: string; menu: string; accent: string };

/**
 * Définition d'un thème. Deux façons d'en ajouter :
 *  - depuis la référence Glassy v2 : ajouter son id dans tools/importer-themes.mjs puis `npm run themes:importer` ;
 *  - à la main : src/styles/themes/<id>.css (toutes les variables ci-dessus), import dans src/styles/tokens.css,
 *    entrée dans THEMES_SOCLE ci-dessous.
 * Le test themes.test.ts refuse un thème incomplet. Le thème apparaît ensuite dans l'administration.
 */
export interface ThemeDefinition {
  id: string;
  nom: string;
  categorie: string;
  description: string;
  /** Trois couleurs représentatives (pastilles du sélecteur). */
  pastilles: string[];
  /** Halos flous derrière le contenu. */
  halos: boolean;
  /** Décor animé propre au thème (réalisé par la tâche S14), ou null. */
  animation: string | null;
  /** Effet de surface (ex. « sheen » : reflet), ou null. */
  effet: string | null;
  /** Variante interne d'un thème dynamique : jamais proposée seule. */
  masque: boolean;
  /** Proposé par défaut dans la liste autorisée (les thèmes de saison ne le sont pas). */
  actifParDefaut: boolean;
  /** Thème dynamique : la variante dépend de l'heure ou de la météo. */
  dynamique?: 'heure' | 'meteo';
  variantes?: string[];
  /** Période d'activation automatique (mois 1-12, jour), bornes incluses. */
  saison?: { du: [number, number]; au: [number, number] };
  apercu: Record<ModeAffichage, Apercu>;
}
