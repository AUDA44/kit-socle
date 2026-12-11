import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { devices, expect, test, type Page } from '@playwright/test';
import { ouvrirAvecApparence } from './app';
import { routesDeLApplication } from './routes';

// Affichage mobile de fin de lot (v24.1), sur les écrans déclarés par les modules (routes sans paramètre), à 320 px de
// large (RGAA 10.11, WCAG 1.4.10 « Redistribution » : aucune perte d'information ni défilement horizontal à 320 px) :
// 1. bloquant : la page ne défile pas horizontalement ;
// 2. bloquant : aucun texte ne sort de sa boîte ni de l'écran (ex. montants de cartes qui se chevauchent) ;
// 3. signalé : cibles tactiles de moins de 24 px sans l'espacement que tolère la WCAG 2.5.8.
// Mesure en mouvement réduit (compteurs et entrées coupés) : la valeur mesurée est la valeur finale.
// Limites : fiches, fenêtres et formulaires ouverts ne sont pas parcourus (à vérifier à la passe de design).
// Résultat écrit dans reports/mobile.json.
const LARGEUR = 320;
test.use({ ...devices['Pixel 7'], viewport: { width: LARGEUR, height: 700 } });
test.beforeAll(() => rmSync('reports/mobile.json', { force: true }));

interface Mesure {
  largeurPage: number;
  largeurFenetre: number;
  textes: string[];
  cibles: string[];
}

/** Attend que la route soit prise en compte (une route peut en rediriger une autre) puis deux images de mise en page. */
async function attendreRoute(page: Page, route: string) {
  await page.waitForFunction((r) => window.location.hash.startsWith(r), route, { timeout: 2000 }).catch(() => undefined);
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(null)))));
}

function mesurer(page: Page): Promise<Mesure> {
  return page.evaluate(() => {
    const TOLERANCE = 1;
    const cache = (e: Element) => e.closest('[aria-hidden="true"],[hidden],.sr-only') !== null;
    const bloc = (e: Element) => {
      const s = getComputedStyle(e);
      return s.display !== 'inline' && s.display !== 'contents';
    };
    const decrire = (e: Element) =>
      `${e.tagName.toLowerCase()}${e.getAttribute('data-testid') ? `[${e.getAttribute('data-testid')}]` : ''} « ${(e.textContent ?? '').trim().slice(0, 40)} »`;

    // Chaque bout de texte est mesuré tel qu'il est dessiné (Range) et comparé à la fenêtre et à la zone de contenu de
    // chacune des boîtes qui le contiennent, jusqu'à la première en position absolue ou fixe (une pastille, un menu
    // déroulant sont leur propre boîte). Ignoré : texte coupé volontairement (points de suspension) ou dans une zone qui
    // défile ou masque (tableau large, Kanban).
    const textes: string[] = [];
    const vus = new Set<Element>();
    const marcheur = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
      if (!(n.textContent ?? '').trim() || !n.parentElement || cache(n.parentElement)) continue;
      let boite: Element = n.parentElement;
      while (!bloc(boite) && boite.parentElement) boite = boite.parentElement;
      let coupe = false;
      for (let a: Element | null = n.parentElement; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX !== 'visible' || s.textOverflow === 'ellipsis') coupe = true;
        if (a === boite) break;
      }
      for (let a = boite.parentElement; a && a !== document.body && !coupe; a = a.parentElement)
        if (getComputedStyle(a).overflowX !== 'visible') coupe = true;
      if (coupe) continue;
      const plage = document.createRange();
      plage.selectNodeContents(n);
      const t = plage.getBoundingClientRect();
      if (t.width === 0) continue;
      for (let a: Element | null = boite; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.display === 'contents') continue; // pas de boîte à elle (regroupement sans effet sur la mise en page)
        const b = a.getBoundingClientRect();
        const droite = Math.min(b.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight), window.innerWidth);
        const gauche = b.left + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft);
        if (t.right > droite + TOLERANCE || t.left < gauche - TOLERANCE) {
          if (!vus.has(a)) textes.push(`${decrire(a)} : texte de ${Math.round(t.width)} px pour ${Math.round(droite - gauche)} px`);
          vus.add(a);
          break;
        }
        if (s.position === 'absolute' || s.position === 'fixed') break;
      }
    }

    // WCAG 2.5.8 : une cible de moins de 24 px passe si un cercle de 24 px centré sur elle ne touche aucune autre cible
    // et le cercle d'aucune autre petite cible. Exceptions : lien dans une phrase, case dont le libellé est cliquable.
    const selecteur =
      'button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], a[href]';
    const libelleSuffisant = (e: Element) =>
      e instanceof HTMLInputElement &&
      [...(e.labels ?? [])].some((l) => {
        const r = l.getBoundingClientRect();
        return r.width >= 24 && r.height >= 24;
      });
    const cibles = [...document.querySelectorAll(selecteur)].filter((e) => {
      if (cache(e) || libelleSuffisant(e)) return false;
      if (e.tagName === 'A' && getComputedStyle(e).display === 'inline') return false;
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const rects = cibles.map((e) => e.getBoundingClientRect());
    const petite = (r: DOMRect) => r.width < 24 || r.height < 24;
    const centre = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const;
    const distanceAuRect = ([x, y]: readonly [number, number], r: DOMRect) =>
      Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    const problemes: string[] = [];
    rects.forEach((r, i) => {
      if (!petite(r)) return;
      const c = centre(r);
      const gene = rects.some((o, j) => {
        if (j === i || cibles[j]!.contains(cibles[i]!) || cibles[i]!.contains(cibles[j]!)) return false;
        const c2 = centre(o);
        return distanceAuRect(c, o) < 12 || (petite(o) && Math.hypot(c[0] - c2[0], c[1] - c2[1]) < 24);
      });
      if (gene) problemes.push(`${decrire(cibles[i]!)} : ${Math.round(r.width)} × ${Math.round(r.height)} px`);
    });

    return {
      largeurPage: document.documentElement.scrollWidth,
      largeurFenetre: document.documentElement.clientWidth,
      textes,
      cibles: problemes,
    };
  });
}

function bloquants(route: string, m: Mesure): string[] {
  return [
    ...(m.largeurPage > m.largeurFenetre
      ? [`${route} · la page défile horizontalement (${m.largeurPage} px pour ${m.largeurFenetre} px)`]
      : []),
    ...m.textes.map((t) => `${route} · texte qui sort de sa boîte : ${t}`),
  ];
}

// Page témoin : prouve que le contrôle voit les vrais débordements et ignore les faux (sinon il ne protège de rien).
test('Mobile : le contrôle détecte les débordements (page témoin)', async ({ page }) => {
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0">
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;width:300px">
      <div style="border:1px solid"><span>Libellé</span><div style="display:flex"><span style="font-size:32px">12&#8239;345&#8239;678&nbsp;€</span></div></div>
      <div style="border:1px solid"><span>Voisin</span></div>
    </div>
    <p style="width:100px"><span>Unmotextrêmementlongsansespacequidéborde</span></p>
    <a href="#" style="display:inline-block;position:relative;width:80px">Lien<span style="position:absolute;left:90px">3</span></a>
    <p style="width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Texte coupé volontairement par des points</p>
    <div style="overflow-x:auto;width:200px"><table><tr><td style="white-space:nowrap">Tableau large qui défile dans son conteneur</td></tr></table></div>
  </body>`);
  const m = await mesurer(page);
  expect(m.textes.map((t) => t.split(' : ')[0]!.replace(/\s+/g, ' '))).toEqual([
    'div « 12 345 678 € »',
    'p « Unmotextrêmementlongsansespacequidéborde »',
  ]);
});

test(`Mobile : tous les écrans à ${LARGEUR} px`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ouvrirAvecApparence(page, 'classique', 'clair');
  const routes = await routesDeLApplication(page);
  const ecrans: { route: string; mesure: Mesure }[] = [];
  for (const route of routes) {
    await page.evaluate((r) => (window.location.hash = r), route);
    await attendreRoute(page, route);
    ecrans.push({ route, mesure: await mesurer(page) });
  }
  mkdirSync('reports', { recursive: true });
  writeFileSync('reports/mobile.json', `${JSON.stringify({ largeur: LARGEUR, ecrans }, null, 2)}\n`);

  const cibles = ecrans.flatMap(({ route, mesure }) => mesure.cibles.map((c) => `${route} · ${c}`));
  if (cibles.length) console.warn(`[mobile] Cibles tactiles trop petites ou trop serrées (WCAG 2.5.8, à revoir) :\n${cibles.join('\n')}`);

  const erreurs = ecrans.flatMap(({ route, mesure }) => bloquants(route, mesure));
  expect(
    erreurs,
    `Affichage mobile à ${LARGEUR} px : une grille qui ne passe pas à une colonne ou une valeur trop large (skill interface-socle § 5) :\n${erreurs.join('\n')}`,
  ).toEqual([]);
});
