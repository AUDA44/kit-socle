import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ouvrirAvecApparence } from './app';
import { routesDeLApplication } from './routes';

// Navigation au clavier de fin de lot (RGAA thèmes 10 et 12), sur tous les écrans déclarés par les modules :
// 1. lien d'évitement « Aller au contenu » en premier, qui mène au contenu ;
// 2. focus visible sur chaque élément atteint par Tab (WCAG 2.4.7) : contour opaque d'au moins 3:1 avec le fond (1.4.11), ou ombre
//    qui n'apparaît qu'au focus ;
// 3. aucun piège (2.1.2) : Tab parcourt les éléments de l'écran au lieu de tourner sur deux ou trois ;
// 4. ordre de tabulation (2.4.3, échec F44) : aucun tabindex positif, l'ordre suit celui du document.
// Résultat écrit dans reports/clavier.json (lu par le rapport qualité).
const TABULATIONS = 40;
// Résultat de ce lot seulement : un test sauté ne doit pas laisser lire un ancien résultat.
test.beforeAll(() => rmSync('reports/clavier.json', { force: true }));

interface Focus {
  description: string;
  visible: boolean;
  dansContenu: boolean;
}

async function focusActuel(page: Page): Promise<Focus | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const style = getComputedStyle(el);
    // Couleur lue « rgb(a)(r, g, b[, a]) » ; luminance relative et rapport de contraste WCAG.
    const rgba = (c: string): number[] | null => {
      const m = /rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(c);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : null;
    };
    const lum = ([r = 0, g = 0, b = 0]: number[]) =>
      [r, g, b]
        .map((v) => v / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    let fond: number[] = [255, 255, 255, 1];
    for (let n: HTMLElement | null = el.parentElement; n; n = n.parentElement) {
      const f = rgba(getComputedStyle(n).backgroundColor);
      if (f && (f[3] ?? 1) > 0.5) {
        fond = f;
        break;
      }
    }
    const couleurContour = rgba(style.outlineColor);
    const contraste = couleurContour
      ? (Math.max(lum(couleurContour), lum(fond)) + 0.05) / (Math.min(lum(couleurContour), lum(fond)) + 0.05)
      : 0;
    // Un contour transparent ou trop pâle (outline-none de Tailwind, couleur du fond) n'est pas un focus visible.
    const contour = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && (couleurContour?.[3] ?? 0) > 0 && contraste >= 3;
    // Une ombre ne compte que si elle apparaît avec le focus (une ombre permanente n'indique rien).
    const ombreFocus = style.boxShadow;
    const copie = el.cloneNode(false) as HTMLElement;
    // Copie inerte : sans identifiant, nom ni état coché (une radio du même groupe décocherait l'originale).
    for (const attribut of ['id', 'name', 'checked', 'autofocus']) copie.removeAttribute(attribut);
    copie.style.position = 'absolute';
    copie.style.visibility = 'hidden';
    el.parentElement?.appendChild(copie);
    const ombreRepos = getComputedStyle(copie).boxShadow;
    copie.remove();
    // Ombre de focus : acceptée seulement si sa couleur atteint 3:1 avec le fond.
    const couleurOmbre = rgba(ombreFocus);
    const contrasteOmbre = couleurOmbre
      ? (Math.max(lum(couleurOmbre), lum(fond)) + 0.05) / (Math.min(lum(couleurOmbre), lum(fond)) + 0.05)
      : 0;
    const ombre =
      ombreFocus !== 'none' && ombreFocus !== '' && ombreFocus !== ombreRepos && (couleurOmbre?.[3] ?? 0) > 0 && contrasteOmbre >= 3;
    const texte = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const id = el.dataset.testid ? `[data-testid=${el.dataset.testid}]` : el.id ? `#${el.id}` : '';
    return {
      description: `${el.tagName.toLowerCase()}${id} « ${texte} »`,
      visible: contour || ombre,
      dansContenu: el.closest('#contenu') !== null,
    };
  });
}

/** Éléments focalisables et visibles de la page (hors éléments retirés de la tabulation). */
async function nombreFocalisables(page: Page, dansContenu: boolean): Promise<number> {
  return page.evaluate((contenu) => {
    const racine = contenu ? document.getElementById('contenu') : document;
    if (!racine) return 0;
    const selecteur =
      'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
    return [...racine.querySelectorAll<HTMLElement>(selecteur)].filter((el) => el.getClientRects().length > 0 && el.tabIndex >= 0).length;
  }, dansContenu);
}

/** Point de départ de la tabulation en haut de la page (un simple blur laisse le départ sur le dernier élément). */
async function depuisLeHaut(page: Page): Promise<void> {
  await page.evaluate(() => {
    let depart = document.getElementById('depart-clavier');
    if (!depart) {
      depart = document.createElement('span');
      depart.id = 'depart-clavier';
      depart.tabIndex = -1;
      document.body.prepend(depart);
    }
    depart.focus();
    window.scrollTo(0, 0);
  });
}

/** Focus atteint au Tab, relu après la fin d'une éventuelle transition du contour. */
async function tabulation(page: Page): Promise<Focus | null> {
  await page.keyboard.press('Tab');
  const f = await focusActuel(page);
  if (!f || f.visible) return f;
  await page.waitForTimeout(400);
  return focusActuel(page);
}

test('Clavier : évitement, focus visible et aucun piège sur tous les écrans', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ouvrirAvecApparence(page, 'classique', 'clair');
  const routes = await routesDeLApplication(page);
  test.skip((await page.locator('#contenu').count()) === 0, 'Pas encore de coquille (kit nu, avant la variante) : rien à parcourir.');
  // Deux thèmes : le classique clair (menu latéral sombre) et le glassy sombre (surfaces translucides).
  const THEMES_CLAVIER = [
    ['classique', 'clair'],
    ['glassy', 'sombre'],
  ] as const;
  test.setTimeout(30_000 + THEMES_CLAVIER.length * routes.length * 20_000);
  const problemes: string[] = [];
  let focusVerifies = 0;
  for (const [theme, mode] of THEMES_CLAVIER) {
    await ouvrirAvecApparence(page, theme, mode);
    for (const route of routes) {
      await page.evaluate((r) => (window.location.hash = r), route);
      await page.waitForTimeout(150);
      await depuisLeHaut(page);

      // 1. Lien d'évitement en premier, qui mène au contenu.
      const premier = await tabulation(page);
      if (!premier?.description.includes('aller-au-contenu')) {
        problemes.push(
          `${theme} ${mode} ${route} · premier élément au clavier : ${premier?.description ?? 'aucun'} (attendu : « Aller au contenu »)`,
        );
      } else {
        await page.keyboard.press('Enter');
        const cible = await page.evaluate(() => document.activeElement?.id ?? '');
        if (cible !== 'contenu')
          problemes.push(`${theme} ${mode} ${route} · « Aller au contenu » ne mène pas au contenu (focus sur « ${cible} »)`);
      }

      // 4. Ordre de tabulation : aucun tabindex positif (il ferait sauter l'ordre du document).
      const positifs = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[tabindex]')].filter((el) => el.tabIndex > 0).map((el) => el.outerHTML.slice(0, 60)),
      );
      for (const p of positifs) problemes.push(`${theme} ${mode} ${route} · tabindex positif (ordre de tabulation forcé) : ${p}`);

      // 2 et 3. Parcours au Tab depuis le début de la page.
      await depuisLeHaut(page);
      const vus = new Set<string>();
      let atteintContenu = false;
      for (let i = 0; i < TABULATIONS; i++) {
        const f = await tabulation(page);
        if (!f || f.description.includes('depart-clavier')) continue;
        if (!f.visible) problemes.push(`${theme} ${mode} ${route} · focus invisible ou trop pâle (contraste < 3:1) sur ${f.description}`);
        focusVerifies++;
        vus.add(f.description);
        atteintContenu ||= f.dansContenu;
      }
      const total = await nombreFocalisables(page, false);
      if (total > 3 && vus.size <= 3)
        problemes.push(`${theme} ${mode} ${route} · piège au clavier : Tab tourne sur ${[...vus].join(', ')}`);
      if (!atteintContenu && (await nombreFocalisables(page, true)) > 0 && total <= TABULATIONS)
        problemes.push(`${theme} ${mode} ${route} · le contenu n'est pas atteint au clavier en ${TABULATIONS} tabulations`);
      // Échap ferme ce qui aurait été ouvert (menu, fenêtre) avant l'écran suivant.
      await page.keyboard.press('Escape');
    }
  }
  mkdirSync('reports', { recursive: true });
  writeFileSync(
    'reports/clavier.json',
    `${JSON.stringify(
      {
        ecrans: routes.length,
        themes: THEMES_CLAVIER.map(([t, m]) => `${t} ${m}`),
        focusVerifies,
        verifications: ['evitement', 'focus-visible-contraste', 'sans-piege', 'ordre-sans-tabindex-positif'],
        problemes: [...new Set(problemes)],
      },
      null,
      2,
    )}\n`,
  );
  expect([...new Set(problemes)], `Problèmes de navigation au clavier :\n${[...new Set(problemes)].join('\n')}`).toEqual([]);
});

test('Couleurs forcées (contraste élevé de Windows) : focus visible et boutons délimités', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await ouvrirAvecApparence(page, 'classique', 'clair');
  test.skip((await page.locator('#contenu').count()) === 0, 'Pas encore de coquille (kit nu, avant la variante).');
  const problemes: string[] = [];
  await depuisLeHaut(page);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const etat = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el.id === 'depart-clavier') return null;
      const s = getComputedStyle(el);
      return { nom: el.dataset.testid ?? el.tagName.toLowerCase(), contour: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 };
    });
    if (etat && !etat.contour) problemes.push(`focus sans contour en couleurs forcées : ${etat.nom}`);
  }
  const sansBord = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button')]
      .filter((b) => b.getClientRects().length > 0)
      .filter((b) => {
        const s = getComputedStyle(b);
        return ['Top', 'Right', 'Bottom', 'Left'].every((c) => parseFloat(s.getPropertyValue(`border-${c.toLowerCase()}-width`)) === 0);
      })
      .map((b) => b.dataset.testid ?? b.textContent?.trim().slice(0, 30) ?? 'bouton'),
  );
  for (const b of sansBord) problemes.push(`bouton sans bordure en couleurs forcées : ${b}`);
  expect([...new Set(problemes)]).toEqual([]);
});
