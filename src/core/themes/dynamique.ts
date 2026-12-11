import { THEMES, themeParId, type ParametresApparence } from './registre';
import type { ModeAffichage, ThemeDefinition } from './types';

export type Meteo = 'soleil' | 'pluie' | 'neige' | 'brouillard' | 'orage';

/** Phases du thème « Heure du jour » (heures locales ; la nuit va de 21 h à 5 h). */
const PHASES: Array<[string, number, number, ModeAffichage]> = [
  ['heure-aube', 5, 8, 'clair'],
  ['heure-jour', 8, 18, 'clair'],
  ['heure-crepuscule', 18, 21, 'sombre'],
  ['heure-nuit', 21, 29, 'sombre'],
];

export function phaseHeure(date: Date): { variante: string; mode: ModeAffichage } {
  let h = date.getHours();
  if (h < 5) h += 24;
  const p = PHASES.find(([, de, a]) => h >= de && h < a) ?? (PHASES[3] as (typeof PHASES)[number]);
  return { variante: p[0], mode: p[3] };
}

/** Code météo WMO (Open-Meteo) → variante du thème Météo. */
export function meteoDepuisCodeWmo(code: number): Meteo {
  if (code <= 1) return 'soleil';
  if (code === 2 || code === 3 || code === 45 || code === 48) return 'brouillard';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'neige';
  if (code >= 95) return 'orage';
  return 'pluie';
}

/** Thème de saison en cours (bornes incluses, périodes à cheval sur l'année gérées), avec une clé par occurrence. */
export function saisonCourante(date: Date, themes: readonly ThemeDefinition[] = THEMES): { theme: ThemeDefinition; cle: string } | null {
  const v = (date.getMonth() + 1) * 100 + date.getDate();
  const annee = date.getFullYear();
  for (const t of themes) {
    if (!t.saison) continue;
    const du = t.saison.du[0] * 100 + t.saison.du[1];
    const au = t.saison.au[0] * 100 + t.saison.au[1];
    if (du <= au && v >= du && v <= au) return { theme: t, cle: `${t.id}-${annee}` };
    if (du > au && v >= du) return { theme: t, cle: `${t.id}-${annee}` };
    if (du > au && v <= au) return { theme: t, cle: `${t.id}-${annee - 1}` };
  }
  return null;
}

export function themesAutorises(parametres: ParametresApparence): string[] {
  return parametres.themesAutorises.length > 0
    ? parametres.themesAutorises
    : THEMES.filter((t) => t.actifParDefaut && !t.masque).map((t) => t.id);
}

export interface ContexteTheme {
  date?: Date;
  meteo?: Meteo | null;
  /** Clé de saison pour laquelle l'utilisateur a choisi un autre thème (la saison ne s'impose plus). */
  derogationSaison?: string | null;
}

/**
 * Thème réellement affiché : saison automatique (si activée, autorisée et non écartée par l'utilisateur),
 * puis résolution des thèmes dynamiques (heure → variante + mode, météo → variante).
 */
export function themeEffectif(
  themeChoisi: string,
  parametres: ParametresApparence,
  contexte: ContexteTheme = {},
): { theme: ThemeDefinition; css: string; modeDynamique: ModeAffichage | null; saison: string | null } {
  const date = contexte.date ?? new Date();
  let base = themeParId(themeChoisi);
  let saison: string | null = null;
  if (parametres.saisonsAuto) {
    const s = saisonCourante(date);
    if (s && s.cle !== contexte.derogationSaison && themesAutorises(parametres).includes(s.theme.id)) {
      base = s.theme;
      saison = s.cle;
    }
  }
  if (base.dynamique === 'heure') {
    const p = phaseHeure(date);
    return { theme: base, css: p.variante, modeDynamique: p.mode, saison };
  }
  if (base.dynamique === 'meteo') {
    return { theme: base, css: `meteo-${contexte.meteo ?? 'soleil'}`, modeDynamique: null, saison };
  }
  return { theme: base, css: base.id, modeDynamique: null, saison };
}
