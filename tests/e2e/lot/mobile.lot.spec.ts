import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { devices, expect, test, type Page } from '@playwright/test';
import { ouvrirAvecApparence } from './app';
import { routesDeLApplication } from './routes';

// Affichage mobile et tablette de fin de lot (v24.1, tablette v24.2), sur les écrans déclarés par les modules (routes sans
// paramètre) et l'écran de connexion, à 320 px (téléphone), 768 px (tablette en portrait) et 1024 px (tablette en paysage) :
// RGAA 10.11, WCAG 1.4.10 « Redistribution » (aucune perte d'information ni défilement horizontal à 320 px).
// 1. bloquant : la page ne défile pas horizontalement ;
// 2. bloquant : aucun texte ne sort de sa boîte ni de l'écran (ex. montants de cartes qui se chevauchent) ;
// 3. signalé : cibles tactiles de moins de 24 px sans l'espacement que tolère la WCAG 2.5.8.
// Sous le seuil de src/core/app/seuils.ts, le menu est dans un tiroir : ouverture, choix d'une page, Échap et retour du
// focus sont vérifiés à 320 et 768 px, et le tiroir ouvert est mesuré comme un écran.
// Mesure en mouvement réduit (compteurs et entrées coupés) : la valeur mesurée est la valeur finale.
// Limites : fiches, fenêtres et formulaires ouverts des modules ne sont pas parcourus (à vérifier à la passe de design).
// Résultat écrit dans reports/mobile.json.
const FORMATS = [
  { nom: 'telephone', largeur: 320, hauteur: 700 },
  { nom: 'tablette-portrait', largeur: 768, hauteur: 1024 },
  { nom: 'tablette-paysage', largeur: 1024, hauteur: 768 },
] as const;
test.use({ ...devices['Pixel 7'] });
// Rapport complété format par format (un test relancé dans un autre processus ne fait pas disparaître les autres formats) ;
// chaque format est réécrit à chaque passage.
function ecrireRapport(format: string, largeur: number, ecrans: { route: string; mesure: Mesure }[]) {
  let formats: Record<string, unknown> = {};
  try {
    if (existsSync('reports/mobile.json')) formats = JSON.parse(readFileSync('reports/mobile.json', 'utf8')).formats ?? {};
  } catch {
    formats = {}; // rapport illisible (écriture interrompue) : il est réécrit
  }
  mkdirSync('reports', { recursive: true });
  writeFileSync('reports/mobile.json', `${JSON.stringify({ formats: { ...formats, [format]: { largeur, ecrans } } }, null, 2)}\n`);
}

interface Mesure {
  largeurPage: number;
  largeurFenetre: number;
  /** Zones de page (contenu, tiroir…) qui défilent en largeur : la page défile, même si le document ne le montre pas. */
  zonesQuiDefilent: string[];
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
    // défile vraiment en largeur (tableau large, Kanban). Points de suspension : `truncate` ou `line-clamp-N`. Une boîte qui masque (`overflow: hidden`) sans points de
    // suspension ne fait pas ignorer le texte : il serait coupé sans que personne le voie (v24.2).
    // Zones de page (coquille, contenu, menu, tiroir) : jamais une « zone qui défile » ; si elles défilent en largeur,
    // c'est la page qui défile (bloquant).
    const ZONES_DE_PAGE = '.socle-coquille, #contenu, [data-testid="menu-tiroir"], [data-testid="menu-lateral"], .liens-menu';
    const defileEnLargeur = (a: Element) => {
      const s = getComputedStyle(a);
      return (s.overflowX === 'auto' || s.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1;
    };
    const zonesQuiDefilent = [...document.querySelectorAll(ZONES_DE_PAGE)]
      .filter((a) => a.scrollWidth > a.clientWidth + 1 && getComputedStyle(a).overflowX !== 'visible')
      .map(
        (a) =>
          `${a.id ? `#${a.id}` : (a.getAttribute('data-testid') ?? a.className.toString().split(' ')[0])} (${a.scrollWidth} px pour ${a.clientWidth} px)`,
      );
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
        const pointsDeSuspension = s.textOverflow === 'ellipsis' || (s.webkitLineClamp !== 'none' && s.webkitLineClamp !== '');
        if (pointsDeSuspension && s.overflowX !== 'visible') coupe = true;
        if (a === boite) break;
      }
      for (let a: Element | null = n.parentElement; a && a !== document.body && !coupe; a = a.parentElement)
        if (!a.matches(ZONES_DE_PAGE) && defileEnLargeur(a)) coupe = true;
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
      zonesQuiDefilent,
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
    ...(m.zonesQuiDefilent ?? []).map((z) => `${route} · la page défile horizontalement dans ${z}`),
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
    <p style="width:100px;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere">Texte limité volontairement à deux lignes, coupé par des points à la fin</p>
    <div style="overflow-x:auto;width:200px"><table><tr><td style="white-space:nowrap">Tableau large qui défile dans son conteneur</td></tr></table></div>
    <div style="overflow:hidden;width:100px;border:1px solid"><span>Carteauxbordsarrondisquimasquesontexte</span></div>
    <div style="overflow-y:auto;width:100px;height:40px"><span>Listequidéfileenhauteurseulement</span></div>
    <div data-testid="menu-tiroir" style="overflow-y:auto;width:100px;height:40px"><span>Menuquidéfileenlargeur</span></div>
  </body>`);
  const m = await mesurer(page);
  expect(m.textes.map((t) => t.split(' : ')[0]!.replace(/\s+/g, ' '))).toEqual([
    'div « 12 345 678 € »',
    'p « Unmotextrêmementlongsansespacequidéborde »',
    'div « Carteauxbordsarrondisquimasquesontexte »',
    'div[menu-tiroir] « Menuquidéfileenlargeur »',
  ]);
  // Une zone de page (ici le tiroir) qui défile en largeur : la page défile.
  expect(m.zonesQuiDefilent).toEqual([expect.stringMatching(/^menu-tiroir \(\d+ px pour 100 px\)$/)]);
});

/** Tiroir du menu présent (sous le seuil) : ouvert par le bouton « Menu ». */
async function ouvrirTiroir(page: Page) {
  await page.getByTestId('ouvrir-menu').click();
  await expect(page.getByTestId('menu-tiroir')).toBeVisible();
}

for (const format of FORMATS) {
  test.describe(`${format.nom} (${format.largeur} px)`, () => {
    test.use({ viewport: { width: format.largeur, height: format.hauteur } });

    test(`Mobile : tous les écrans à ${format.largeur} px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await ouvrirAvecApparence(page, 'classique', 'clair');
      const routes = await routesDeLApplication(page);
      test.setTimeout(60_000 + routes.length * 4_000); // proportionnelle au nombre d'écrans (v24.7)
      const ecrans: { route: string; mesure: Mesure }[] = [];
      for (const route of routes) {
        await page.evaluate((r) => (window.location.hash = r), route);
        await attendreRoute(page, route);
        ecrans.push({ route, mesure: await mesurer(page) });
      }
      // Sous le seuil : le tiroir ouvert est mesuré, puis l'écran de connexion (déconnexion depuis le tiroir ou le menu).
      if (await page.getByTestId('ouvrir-menu').isVisible()) {
        await ouvrirTiroir(page);
        ecrans.push({ route: 'menu (tiroir ouvert)', mesure: await mesurer(page) });
      }
      const deconnexion = page.getByTestId('deconnexion');
      if (await deconnexion.isVisible()) {
        await deconnexion.click();
        await page
          .getByTestId('page-connexion')
          .waitFor({ timeout: 3000 })
          .catch(() => undefined);
        await attendreRoute(page, '#');
        ecrans.push({ route: 'connexion', mesure: await mesurer(page) });
      }
      ecrireRapport(format.nom, format.largeur, ecrans);

      const cibles = ecrans.flatMap(({ route, mesure }) => mesure.cibles.map((c) => `${route} · ${c}`));
      if (cibles.length)
        console.warn(
          `[mobile] ${format.largeur} px : cibles tactiles trop petites ou trop serrées (WCAG 2.5.8, à revoir) :\n${cibles.join('\n')}`,
        );

      const erreurs = ecrans.flatMap(({ route, mesure }) => bloquants(route, mesure));
      expect(
        erreurs,
        `Affichage à ${format.largeur} px : une grille qui ne passe pas à une colonne ou une valeur trop large (skill interface-socle § 5) :\n${erreurs.join('\n')}`,
      ).toEqual([]);
    });

    if (format.largeur < 1024) {
      test(`Tiroir du menu à ${format.largeur} px : page choisie, Échap, focus rendu`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await ouvrirAvecApparence(page, 'classique', 'clair');
        await expect(page.getByTestId('menu-lateral')).toHaveCount(0);
        const bouton = page.getByTestId('ouvrir-menu');
        const boite = await bouton.boundingBox();
        expect(Math.min(boite!.width, boite!.height), 'bouton « Menu » d’au moins 44 px').toBeGreaterThanOrEqual(44);
        await expect(bouton).toHaveAttribute('aria-expanded', 'false');

        // Ouverture : fenêtre modale liée au bouton, page bloquée.
        await ouvrirTiroir(page);
        await expect(bouton).toHaveAttribute('aria-expanded', 'true');
        const id = await page.getByTestId('menu-tiroir').getAttribute('id');
        await expect(bouton).toHaveAttribute('aria-controls', id!);
        await expect(page.getByTestId('menu-tiroir')).toHaveAttribute('role', 'dialog');
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
        const largeurTiroir = (await page.getByTestId('menu-tiroir').boundingBox())!.width;
        if (format.largeur < 640) expect(largeurTiroir).toBe(format.largeur);
        else expect(largeurTiroir).toBeLessThanOrEqual(330);

        // Focus piégé : à chaque Tab (dans les deux sens), le focus reste dans le tiroir.
        for (const touche of [...Array<string>(30).fill('Tab'), ...Array<string>(30).fill('Shift+Tab')]) {
          await page.keyboard.press(touche);
          expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="menu-tiroir"]')), touche).toBe(true);
        }

        // Choix d'une page (autre que la page courante) : le tiroir se ferme, la page change, le focus revient au bouton.
        const lien = page.getByTestId('menu-tiroir').locator('a[href^="#"]:not([aria-current="page"])').first();
        const cible = await lien.getAttribute('href');
        await lien.click();
        await expect(page.getByTestId('menu-tiroir')).toHaveCount(0);
        await page.waitForFunction((h) => window.location.hash === h, cible);
        await expect(bouton).toBeFocused();
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');

        // Réouverture puis Échap, puis clic sur le fond.
        await ouvrirTiroir(page);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('menu-tiroir')).toHaveCount(0);
        await expect(bouton).toBeFocused();
        // Clic sur le fond (tablette ; sur téléphone, le tiroir couvre tout l'écran).
        if (format.largeur >= 640) {
          await ouvrirTiroir(page);
          await page.mouse.click(format.largeur - 5, format.hauteur / 2);
          await expect(page.getByTestId('menu-tiroir')).toHaveCount(0);
        }
      });
    }
  });
}
