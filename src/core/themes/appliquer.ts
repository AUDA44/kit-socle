import { themeEffectif, type ContexteTheme } from './dynamique';
import { PARAMETRES_APPARENCE_DEFAUT, parametresApparenceSchema, type ModeAffichage, type ParametresApparence } from './registre';

const CLE_CACHE = 'socle.apparence';
const CLE_MODE_UTILISATEUR = 'socle.mode-utilisateur';

/** Mode effectif : imposé par l'administrateur, sinon choix de l'utilisateur, sinon réglage du poste. */
export function resoudreMode(
  parametres: ParametresApparence,
  choixUtilisateur: ModeAffichage | null,
  systemeSombre: boolean,
): ModeAffichage {
  if (parametres.mode !== 'utilisateur') return parametres.mode;
  return choixUtilisateur ?? (systemeSombre ? 'sombre' : 'clair');
}

/**
 * Pose les attributs lus par les feuilles de style de src/styles/themes sur l'élément racine.
 * Priorité du mode : imposé par l'administrateur > imposé par un thème dynamique (heure) > choix utilisateur > poste.
 */
export function appliquerApparence(
  racine: HTMLElement,
  parametres: ParametresApparence,
  choixUtilisateur: ModeAffichage | null,
  systemeSombre: boolean,
  contexte: ContexteTheme = {},
): { theme: string; css: string; mode: ModeAffichage; decor: 'aucun' | 'halos'; animation: string | null } {
  const eff = themeEffectif(parametres.theme, parametres, contexte);
  const mode =
    parametres.mode !== 'utilisateur' ? parametres.mode : (eff.modeDynamique ?? resoudreMode(parametres, choixUtilisateur, systemeSombre));
  const decor = parametres.decor && eff.theme.halos ? 'halos' : 'aucun';
  const animation = parametres.decor ? eff.theme.animation : null;
  racine.dataset.theme = eff.css;
  racine.dataset.mode = mode;
  racine.dataset.decor = decor;
  if (animation) racine.dataset.animation = animation;
  else delete racine.dataset.animation;
  if (eff.theme.effet) racine.dataset.effet = eff.theme.effet;
  else delete racine.dataset.effet;
  if (parametres.transparenceReduite) racine.dataset.transparence = 'reduite';
  else delete racine.dataset.transparence;
  return { theme: eff.theme.id, css: eff.css, mode, decor, animation };
}

/** Dernière apparence connue, pour l'appliquer avant le premier affichage (pas de flash). */
export function lireApparenceEnCache(): ParametresApparence {
  try {
    const brut = localStorage.getItem(CLE_CACHE);
    if (!brut) return PARAMETRES_APPARENCE_DEFAUT;
    const res = parametresApparenceSchema.safeParse(JSON.parse(brut));
    return res.success ? res.data : PARAMETRES_APPARENCE_DEFAUT;
  } catch {
    return PARAMETRES_APPARENCE_DEFAUT;
  }
}

export function memoriserApparence(parametres: ParametresApparence): void {
  try {
    localStorage.setItem(CLE_CACHE, JSON.stringify(parametres));
  } catch {
    /* stockage indisponible : l'apparence sera relue au chargement des données */
  }
}

export function lireModeUtilisateur(): ModeAffichage | null {
  try {
    const v = localStorage.getItem(CLE_MODE_UTILISATEUR);
    return v === 'clair' || v === 'sombre' ? v : null;
  } catch {
    return null;
  }
}

export function memoriserModeUtilisateur(mode: ModeAffichage | null): void {
  try {
    if (mode) localStorage.setItem(CLE_MODE_UTILISATEUR, mode);
    else localStorage.removeItem(CLE_MODE_UTILISATEUR);
  } catch {
    /* préférence non mémorisée */
  }
}

export function systemeEnSombre(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}
