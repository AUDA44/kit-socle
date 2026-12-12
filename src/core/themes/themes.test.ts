// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appliquerApparence, resoudreMode } from './appliquer';
import { meteoDepuisCodeWmo, phaseHeure, saisonCourante, themeEffectif, themesAutorises } from './dynamique';
import {
  PARAMETRES_APPARENCE_DEFAUT,
  THEME_PAR_DEFAUT,
  THEMES,
  VARIABLES_THEME,
  VARIABLES_THEME_COMMUNES,
  parametresApparenceSchema,
  themeParId,
  themesProposables,
} from './registre';
import { MODE_SOBRE_PAR_DEFAUT, REGLAGES_SOBRES, estModeSobre } from './sobriete';

const dossier = resolve(__dirname, '../../styles');
const lire = (rel: string) => readFileSync(resolve(dossier, rel), 'utf8');

/** Variables (nom → valeur) du bloc CSS dont le sélecteur est exactement `selecteur`. */
function bloc(css: string, selecteur: string): Map<string, string> {
  const debut = css.indexOf(`${selecteur} {`);
  if (debut < 0) return new Map();
  const fin = css.indexOf('}', debut);
  return new Map(
    [...css.slice(debut, fin).matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1] as string, (m[2] as string).trim()]),
  );
}

/** Fichiers CSS à vérifier : chaque thème non dynamique, et chaque variante d'un thème dynamique. */
const fichiersCss = THEMES.flatMap((t) => (t.dynamique ? [] : [t.id]));

// --- contraste (WCAG) ---
type Rgba = [number, number, number, number];
function couleur(v: string): Rgba | null {
  const hex = v.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (hex) return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), 1];
  const m = v.match(/^rgba?\(([^)]+)\)$/i);
  if (!m) return null;
  const p = (m[1] as string).split(',').map((x) => parseFloat(x));
  return [p[0] as number, p[1] as number, p[2] as number, p[3] ?? 1];
}
const surFond = (c: Rgba, fond: Rgba): Rgba =>
  [0, 1, 2].map((i) => (c[i] as number) * c[3] + (fond[i] as number) * (1 - c[3])).concat(1) as Rgba;
const lum = (c: Rgba) => {
  const [r, g, b] = c.slice(0, 3).map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: Rgba, b: Rgba) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('registre des thèmes', () => {
  it('livre Classique, Glassy et le catalogue importé, identifiants uniques', () => {
    const ids = THEMES.map((t) => t.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'classique',
        'glassy',
        'agrume',
        'ardoise',
        'onyx',
        'platine',
        'contraste',
        'daltonisme',
        'basse-lumiere',
        'heure',
        'meteo',
        'noel',
      ]),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('une dizaine de thèmes actifs par défaut ; les saisons sont désactivées', () => {
    const actifs = themesProposables()
      .filter((t) => t.actifParDefaut)
      .map((t) => t.id);
    // 11 thèmes livrés, plus les thèmes aux couleurs du projet (npm run theme-couleurs).
    expect(actifs.length).toBeGreaterThanOrEqual(11);
    expect(actifs.length).toBeLessThanOrEqual(15);
    expect(THEMES.filter((t) => t.saison).every((t) => !t.actifParDefaut)).toBe(true);
    expect(themesAutorises(PARAMETRES_APPARENCE_DEFAUT)).toEqual(actifs);
  });

  it.each(fichiersCss)('%s : toutes les variables, en clair et en sombre', (id) => {
    const css = lire(`themes/${id}.css`);
    const clair = bloc(css, `[data-theme='${id}']`);
    const sombre = bloc(css, `[data-theme='${id}'][data-mode='sombre']`);
    for (const v of VARIABLES_THEME_COMMUNES) expect(clair.has(v), `${id} : ${v}`).toBe(true);
    for (const v of VARIABLES_THEME) {
      expect(clair.has(v), `${id} clair : ${v}`).toBe(true);
      expect(sombre.has(v), `${id} sombre : ${v}`).toBe(true);
    }
  });

  it.each(fichiersCss)('%s : texte principal lisible (AA) sur le fond et sur les surfaces', (id) => {
    const css = lire(`themes/${id}.css`);
    const clair = bloc(css, `[data-theme='${id}']`);
    const sombre = new Map([...clair, ...bloc(css, `[data-theme='${id}'][data-mode='sombre']`)]);
    for (const vars of [clair, sombre]) {
      const bg = couleur(vars.get('--bg') ?? '');
      const ink = couleur(vars.get('--ink') ?? '');
      const surface = couleur(vars.get('--surface') ?? '');
      // Une couleur que ce test ne sait pas lire n'est pas « réputée bonne » : le test échoue.
      expect(bg && ink, `${id} : --bg ou --ink illisible par le test (${vars.get('--bg')}, ${vars.get('--ink')})`).toBeTruthy();
      if (!bg || !ink) continue;
      expect(contraste(ink, bg), `${id} : texte / fond`).toBeGreaterThanOrEqual(4.5);
      if (surface) expect(contraste(ink, surFond(surface, bg)), `${id} : texte / surface`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(fichiersCss)('%s : texte secondaire (AA) et contour de focus (3:1, WCAG 1.4.11 et 2.4.13)', (id) => {
    const css = lire(`themes/${id}.css`);
    const clair = bloc(css, `[data-theme='${id}']`);
    const sombre = new Map([...clair, ...bloc(css, `[data-theme='${id}'][data-mode='sombre']`)]);
    for (const [mode, vars] of [
      ['clair', clair],
      ['sombre', sombre],
    ] as const) {
      // Valeur d'une variable, références var(--x) suivies ; une couleur présente mais illisible fait échouer le test.
      const valeur = (nom: string, profondeur = 0): string | undefined => {
        const v = vars.get(nom);
        const ref = v && /^var\((--[a-z0-9-]+)\)$/.exec(v)?.[1];
        return ref && profondeur < 5 ? valeur(ref, profondeur + 1) : v;
      };
      const lue = (nom: string, repli?: string): Rgba | null => {
        const brut = valeur(nom) ?? (repli ? valeur(repli) : undefined);
        if (brut === undefined) return null;
        const c = couleur(brut);
        expect(c, `${id} ${mode} : ${nom} illisible par le test (${brut})`).not.toBeNull();
        return c;
      };
      const bg = lue('--bg');
      if (!bg) continue;
      const muted = lue('--muted');
      if (muted) expect(contraste(surFond(muted, bg), bg), `${id} ${mode} : texte secondaire / fond`).toBeGreaterThanOrEqual(4.5);
      const focus = lue('--focus', '--accent');
      if (focus) expect(contraste(surFond(focus, bg), bg), `${id} ${mode} : focus / fond`).toBeGreaterThanOrEqual(3);
      // Menu latéral : texte (4,5:1) et focus, qui y prend la couleur du texte (3:1), sur son propre fond.
      // Fond du menu en dégradé : chaque couleur du dégradé est vérifiée.
      const sideBrut = valeur('--side');
      const fondsMenu = sideBrut?.startsWith('linear-gradient')
        ? [...sideBrut.matchAll(/(#[0-9a-f]{6}|rgba?\([^)]+\))/gi)].map((m) => couleur(m[1] as string))
        : sideBrut !== undefined
          ? [lue('--side')]
          : [];
      expect(fondsMenu.every(Boolean), `${id} ${mode} : couleurs du fond du menu illisibles (${sideBrut})`).toBe(true);
      const sideInk = lue('--side-ink');
      for (const f of fondsMenu)
        if (f && sideInk)
          expect(
            contraste(surFond(sideInk, surFond(f, bg)), surFond(f, bg)),
            `${id} ${mode} : texte du menu / fond du menu`,
          ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chaque fichier de thème est importé', () => {
    const imports = lire('tokens.css') + lire('themes/catalogue.genere.css');
    for (const id of fichiersCss) expect(imports).toContain(`/${id}.css'`);
  });

  it('chaque police de thème est embarquée (ou fournie par le système)', () => {
    const fonts = readFileSync(resolve(__dirname, '../../styles/fonts.ts'), 'utf8');
    const systeme = new Set([
      'Helvetica Neue',
      'Helvetica',
      'Arial',
      'Verdana',
      'Georgia',
      'Segoe UI',
      'Arial Narrow',
      'Impact',
      'Consolas',
    ]);
    for (const id of fichiersCss) {
      const vars = bloc(lire(`themes/${id}.css`), `[data-theme='${id}']`);
      for (const nom of ['--font-body', '--font-display']) {
        const premiere = (vars.get(nom) ?? '').split(',')[0]?.trim().replace(/['"]/g, '') ?? '';
        if (systeme.has(premiere)) continue;
        expect(fonts, `${id} ${nom} : ${premiere}`).toContain(`@fontsource/${premiere.toLowerCase().replace(/ /g, '-')}/`);
      }
    }
  });

  it('un identifiant inconnu retombe sur le thème par défaut', () => {
    expect(themeParId('inexistant').id).toBe(THEME_PAR_DEFAUT);
  });
});

describe('thèmes intelligents', () => {
  it('heure du jour : aube, jour, crépuscule, nuit', () => {
    expect(phaseHeure(new Date(2026, 10, 2, 6, 0))).toEqual({ variante: 'heure-aube', mode: 'clair' });
    expect(phaseHeure(new Date(2026, 10, 2, 12, 0))).toEqual({ variante: 'heure-jour', mode: 'clair' });
    expect(phaseHeure(new Date(2026, 10, 2, 19, 30))).toEqual({ variante: 'heure-crepuscule', mode: 'sombre' });
    expect(phaseHeure(new Date(2026, 10, 2, 2, 0))).toEqual({ variante: 'heure-nuit', mode: 'sombre' });
  });

  it('météo : codes WMO', () => {
    expect([0, 3, 61, 73, 95].map(meteoDepuisCodeWmo)).toEqual(['soleil', 'brouillard', 'pluie', 'neige', 'orage']);
  });

  it('saisons : période à cheval sur deux années', () => {
    expect(saisonCourante(new Date(2026, 11, 24))?.cle).toBe('noel-2026');
    expect(saisonCourante(new Date(2027, 0, 3))?.cle).toBe('noel-2026');
    expect(saisonCourante(new Date(2026, 9, 31))?.cle).toBe('halloween-2026');
    expect(saisonCourante(new Date(2026, 3, 20))).toBeNull();
  });

  it("saison automatique seulement si activée, autorisée, et sauf dérogation de l'utilisateur", () => {
    const p = { ...PARAMETRES_APPARENCE_DEFAUT, theme: 'agrume', themesAutorises: ['agrume', 'noel'] };
    expect(themeEffectif('agrume', { ...PARAMETRES_APPARENCE_DEFAUT, saisonsAuto: true }, { date: new Date(2026, 11, 24) }).css).toBe(
      'agrume',
    );
    const date = new Date(2026, 11, 24);
    expect(themeEffectif('agrume', p, { date }).css).toBe('agrume');
    expect(themeEffectif('agrume', { ...p, saisonsAuto: true }, { date }).css).toBe('noel');
    expect(themeEffectif('agrume', { ...p, saisonsAuto: true }, { date, derogationSaison: 'noel-2026' }).css).toBe('agrume');
  });

  it('thèmes dynamiques : variante et mode', () => {
    const p = PARAMETRES_APPARENCE_DEFAUT;
    expect(themeEffectif('heure', p, { date: new Date(2026, 10, 2, 22, 0) })).toMatchObject({ css: 'heure-nuit', modeDynamique: 'sombre' });
    expect(themeEffectif('meteo', p, { meteo: 'neige' }).css).toBe('meteo-neige');
    expect(themeEffectif('meteo', p).css).toBe('meteo-soleil');
  });
});

describe('paramètres et application', () => {
  it('valeurs par défaut', () => {
    expect(PARAMETRES_APPARENCE_DEFAUT).toEqual({
      theme: THEME_PAR_DEFAUT,
      mode: 'utilisateur',
      decor: true,
      transparenceReduite: false,
      themesAutorises: [],
      saisonsAuto: false,
    });
    expect(parametresApparenceSchema.safeParse({ mode: 'violet' }).success).toBe(false);
  });

  it('résout le mode : imposé > choix utilisateur > poste', () => {
    const p = PARAMETRES_APPARENCE_DEFAUT;
    expect(resoudreMode({ ...p, mode: 'sombre' }, 'clair', false)).toBe('sombre');
    expect(resoudreMode(p, 'clair', true)).toBe('clair');
    expect(resoudreMode(p, null, true)).toBe('sombre');
    expect(resoudreMode(p, null, false)).toBe('clair');
  });

  it("pose les attributs ; halos selon le thème ; décor animé et effet ; mode de l'heure sauf mode imposé", () => {
    const racine = document.createElement('html');
    const glassy = { ...PARAMETRES_APPARENCE_DEFAUT, theme: 'glassy', mode: 'sombre' as const };
    expect(appliquerApparence(racine, glassy, null, false)).toMatchObject({
      theme: 'glassy',
      css: 'glassy',
      mode: 'sombre',
      decor: 'halos',
    });
    expect(appliquerApparence(racine, { ...glassy, decor: false }, null, false).decor).toBe('aucun');
    expect(appliquerApparence(racine, { ...glassy, theme: 'classique' }, null, false).decor).toBe('aucun');
    appliquerApparence(racine, { ...glassy, theme: 'onyx' }, null, false);
    expect(racine.dataset.animation).toBe('golddust');
    expect(racine.dataset.effet).toBe('sheen');
    const heure = { ...PARAMETRES_APPARENCE_DEFAUT, theme: 'heure' };
    expect(appliquerApparence(racine, heure, 'clair', false, { date: new Date(2026, 10, 2, 22, 0) }).mode).toBe('sombre');
    expect(appliquerApparence(racine, { ...heure, mode: 'clair' }, null, false, { date: new Date(2026, 10, 2, 22, 0) }).mode).toBe('clair');
    appliquerApparence(racine, { ...glassy, transparenceReduite: true }, null, false);
    expect(racine.dataset.transparence).toBe('reduite');
  });
});

describe('mode sobre (choix D7)', () => {
  it('les défauts d’apparence suivent MODE_SOBRE_PAR_DEFAUT', () => {
    expect(PARAMETRES_APPARENCE_DEFAUT.decor).toBe(!MODE_SOBRE_PAR_DEFAUT);
    expect(PARAMETRES_APPARENCE_DEFAUT.transparenceReduite).toBe(MODE_SOBRE_PAR_DEFAUT);
    expect(estModeSobre(PARAMETRES_APPARENCE_DEFAUT)).toBe(MODE_SOBRE_PAR_DEFAUT);
  });

  it('le mode sobre coupe les halos et le décor animé, et rend les surfaces opaques', () => {
    const racine = document.createElement('html');
    const sortie = appliquerApparence(racine, { ...PARAMETRES_APPARENCE_DEFAUT, theme: 'glassy', ...REGLAGES_SOBRES }, null, false);
    expect(sortie.decor).toBe('aucun');
    expect(sortie.animation).toBeNull();
    expect(racine.dataset.transparence).toBe('reduite');
  });

  it('un document existant garde ses propres réglages', () => {
    expect(estModeSobre(parametresApparenceSchema.parse({ decor: true, transparenceReduite: false }))).toBe(false);
  });
});
