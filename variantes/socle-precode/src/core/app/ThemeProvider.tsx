import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import {
  appliquerApparence,
  DecorTheme,
  lireApparenceEnCache,
  memoriserApparence,
  themeEffectif,
  type ParametresApparence,
} from '@core/themes';
import { appliquerFavicon } from './favicon';
import { NOM_APPLICATION } from './marque';

export type Theme = 'clair' | 'sombre';
export type ModeTheme = Theme | 'systeme';

/** Préférence clair / sombre / système du poste (le thème lui-même est choisi par l'administrateur, S12). */
export const CLE_THEME = 'socle.mode';

interface ContexteTheme {
  theme: Theme;
  mode: ModeTheme;
  definirMode: (mode: ModeTheme) => void;
  definirTheme: (t: Theme) => void;
  basculerTheme: () => void;
  /** Apparence de l'application en vigueur (choix de l'administrateur, ou aperçu personnel). */
  apparence: ParametresApparence;
  /** Applique une apparence ; `memoriser` : la garde sur ce poste pour le prochain affichage (sinon : aperçu). */
  definirApparence: (parametres: ParametresApparence, options?: { memoriser?: boolean }) => void;
  /** Vrai si l'administrateur impose clair ou sombre : la bascule de chacun est alors masquée. */
  modeImpose: boolean;
}

const Contexte = createContext<ContexteTheme | null>(null);

function lireThemeMemorise(): ModeTheme | null {
  try {
    const v = window.localStorage.getItem(CLE_THEME);
    return v === 'clair' || v === 'sombre' || v === 'systeme' ? v : null;
  } catch {
    return null;
  }
}

function memoriserTheme(t: ModeTheme): void {
  try {
    window.localStorage.setItem(CLE_THEME, t);
  } catch {
    // Stockage indisponible (file:// restreint, navigation privée) : la préférence reste en mémoire.
  }
}

function resoudreMode(mode: ModeTheme): Theme {
  if (mode !== 'systeme') return mode;
  const sombre = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  return sombre ? 'sombre' : 'clair';
}

export function initialiserModeAvantRendu(): void {
  appliquerTheme(resoudreMode(lireThemeMemorise() ?? 'systeme'));
}

/** Applique le mode avec une apparence (par défaut la dernière connue) : attributs data-theme, data-mode… du kit. */
export function appliquerTheme(t: Theme, parametres: ParametresApparence = lireApparenceEnCache()): 'aucun' | 'halos' {
  return appliquerApparence(document.documentElement, parametres, t, t === 'sombre').decor;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ModeTheme>(() => lireThemeMemorise() ?? 'systeme');
  const [theme, setTheme] = useState<Theme>(() => resoudreMode(mode));
  const [apparence, setApparence] = useState<ParametresApparence>(() => lireApparenceEnCache());
  // Décor (halos) du thème choisi par l'administrateur : ne dépend pas du mode clair / sombre.
  const decor = useMemo<'aucun' | 'halos'>(
    () => (apparence.decor && themeEffectif(apparence.theme, apparence, {}).theme.halos ? 'halos' : 'aucun'),
    [apparence],
  );

  useLayoutEffect(() => {
    if (mode !== 'systeme' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const actualiser = () => setTheme(media.matches ? 'sombre' : 'clair');
    media.addEventListener('change', actualiser);
    return () => media.removeEventListener('change', actualiser);
  }, [mode]);

  useLayoutEffect(() => {
    appliquerTheme(theme, apparence);
    appliquerFavicon(NOM_APPLICATION);
  }, [theme, apparence]);

  const definirMode = useCallback((t: ModeTheme) => {
    memoriserTheme(t);
    setMode(t);
    setTheme(resoudreMode(t));
  }, []);
  const definirTheme = useCallback((t: Theme) => definirMode(t), [definirMode]);

  const basculerTheme = useCallback(() => {
    definirMode(theme === 'sombre' ? 'clair' : 'sombre');
  }, [theme, definirMode]);

  const definirApparence = useCallback((parametres: ParametresApparence, options: { memoriser?: boolean } = {}) => {
    if (options.memoriser !== false) memoriserApparence(parametres);
    setApparence(parametres);
  }, []);

  const modeImpose = apparence.mode !== 'utilisateur';
  const valeur = useMemo(
    () => ({ theme, mode, definirMode, definirTheme, basculerTheme, apparence, definirApparence, modeImpose }),
    [theme, mode, definirMode, definirTheme, basculerTheme, apparence, definirApparence, modeImpose],
  );
  return (
    <Contexte.Provider value={valeur}>
      <DecorTheme decor={decor} />
      {children}
    </Contexte.Provider>
  );
}

export function useTheme(): ContexteTheme {
  const c = useContext(Contexte);
  if (!c) throw new Error('useTheme doit être utilisé dans ThemeProvider');
  return c;
}
