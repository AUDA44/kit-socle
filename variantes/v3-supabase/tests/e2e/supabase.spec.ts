import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Variante V3 : sans configuration Supabase (.env.local), l'application construite affiche l'écran « Réessayer ».
// Le stockage et les droits sont testés par les tests unitaires (faux client) et par npm run supabase:tester (SQL).
const appUrl = pathToFileURL(resolve('dist', JSON.parse(readFileSync('package.json', 'utf8')).appFile ?? 'Application.html')).href;

test('Politique de sécurité : connexions limitées à Supabase, aucun script injecté', async ({ page }) => {
  await page.goto(appUrl);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain('https://*.supabase.co');
  const resultat = await page.evaluate(async () => {
    let externe = 'autorisé';
    try {
      await fetch('https://example.com/');
    } catch {
      externe = 'bloqué';
    }
    const s = document.createElement('script');
    s.textContent = 'window.__injecte = true';
    document.head.appendChild(s);
    return { externe, injecte: (window as unknown as { __injecte?: boolean }).__injecte === true };
  });
  expect(resultat).toEqual({ externe: 'bloqué', injecte: false });
});

test('Sans configuration Supabase : message clair et bouton « Réessayer »', async ({ page }) => {
  await page.goto(appUrl);
  await expect(page.getByTestId('ecran-choisir-dossier')).toBeVisible();
  await expect(page.getByText(/Configuration Supabase absente/)).toBeVisible();
  await expect(page.getByTestId('bouton-choisir-dossier')).toHaveText('Réessayer');
});
