import { expect, test } from '@playwright/test';
import { THEME_PAR_DEFAUT } from '../../src/core/themes/registre';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

// Variantes : V2 (dossier server/) servie par son serveur, testée par serveur.spec.ts ; V3 (dossier supabase/).
const V2 = existsSync('server');
const V1 = !V2 && !existsSync('supabase');

const appUrl = pathToFileURL(resolve('dist', JSON.parse(readFileSync('package.json', 'utf8')).appFile ?? 'Application.html')).href;

test('L’application s’ouvre en file:// sans erreur', async ({ page }) => {
  test.skip(V2, 'V2 : application servie par le serveur (serveur.spec.ts)');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(m.text());
  });
  await page.goto(appUrl);
  // Premier lancement sans dossier : écran de démarrage (choix du dossier partagé ou navigateur non compatible).
  await expect(page.locator('[data-testid^="ecran-"]').first()).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('Démonstration : coquille, accueil et administration', async ({ page }) => {
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(`${appUrl}#/demo`);
  await expect(page.getByTestId('menu-lateral')).toBeVisible();
  await page.getByTestId('nav-accueil').click();
  await expect(page.getByTestId('page-accueil')).toBeVisible();
  await page.getByTestId('nav-admin').click();
  await expect(page.getByTestId('page-admin')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('Thème Glassy sombre : attributs posés et halos affichés', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('socle.apparence', JSON.stringify({ theme: 'glassy', mode: 'sombre', decor: true, transparenceReduite: false }));
  });
  await page.goto(appUrl);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'glassy');
  await expect(html).toHaveAttribute('data-mode', 'sombre');
  await expect(page.getByTestId('decor-halos')).toBeAttached();
  const fond = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(fond).toBe('rgb(10, 14, 31)');
});

// Thème par défaut : celui de src/core/themes/registre.ts (THEME_PAR_DEFAUT), réglable au cadrage sans toucher aux tests.
test('Thème par défaut appliqué (Classique : sans halos)', async ({ page }) => {
  await page.goto(appUrl);
  await expect(page.locator('html')).toHaveAttribute('data-theme', THEME_PAR_DEFAUT);
  if ((THEME_PAR_DEFAUT as string) === 'classique') await expect(page.getByTestId('decor-halos')).toHaveCount(0);
});

const THEMES_A_VERIFIER = ['agrume', 'ardoise', 'onyx', 'platine', 'contraste', 'daltonisme', 'basse-lumiere', 'heure', 'meteo', 'noel'];
for (const theme of THEMES_A_VERIFIER) {
  for (const mode of ['clair', 'sombre'] as const) {
    test(`Thème ${theme} (${mode}) : appliqué sans erreur, police et fond du thème`, async ({ page }) => {
      const erreurs: string[] = [];
      page.on('pageerror', (e) => erreurs.push(e.message));
      await page.addInitScript(
        ([t, m]) => {
          localStorage.setItem(
            'socle.apparence',
            JSON.stringify({ theme: t, mode: m, decor: true, transparenceReduite: false, themesAutorises: [], saisonsAuto: false }),
          );
        },
        [theme, mode],
      );
      await page.goto(`${appUrl}#/demo`);
      await expect(page.getByTestId('menu-lateral')).toBeVisible();
      const etat = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return {
          bg: s.getPropertyValue('--bg').trim(),
          corps: getComputedStyle(document.body).backgroundColor,
          police: getComputedStyle(document.body).fontFamily,
        };
      });
      expect(etat.bg).not.toBe('');
      expect(etat.corps).not.toBe('rgba(0, 0, 0, 0)');
      expect(etat.police.length).toBeGreaterThan(0);
      expect(erreurs).toEqual([]);
    });
  }
}

test('Politique de sécurité : aucune connexion sortante ni script injecté (V1)', async ({ page }) => {
  test.skip(!V1, 'V2, V3 : politique propre à la variante (serveur.spec.ts, supabase.spec.ts)');
  await page.goto(appUrl);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'none'");
  const resultat = await page.evaluate(async () => {
    let reseau = 'autorisé';
    try {
      await fetch('https://example.com/');
    } catch {
      reseau = 'bloqué';
    }
    const s = document.createElement('script');
    s.textContent = 'window.__injecte = true';
    document.head.appendChild(s);
    return { reseau, injecte: (window as unknown as { __injecte?: boolean }).__injecte === true };
  });
  expect(resultat).toEqual({ reseau: 'bloqué', injecte: false });
});
