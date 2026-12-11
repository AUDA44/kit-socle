import { expect, test } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const appUrl = pathToFileURL(resolve('dist', JSON.parse(readFileSync('package.json', 'utf8')).appFile ?? 'Application.html')).href;

test('RGPD : onglet Données personnelles et export des données d’une personne', async ({ page }) => {
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(`${appUrl}#/demo`);
  await expect(page.getByTestId('menu-lateral')).toBeVisible();
  await page.evaluate(() => (window.location.hash = '#/admin/rgpd'));
  await expect(page.getByTestId('donnees-personnelles')).toBeVisible();
  await expect(page.locator('[data-testid="conservation-a-jour"], [data-testid="conservation-a-appliquer"]')).toBeVisible();

  const choix = page.getByTestId('export-login');
  const login = await choix.locator('option').nth(1).getAttribute('value');
  expect(login).toBeTruthy();
  await choix.selectOption(login!);
  const [telechargement] = await Promise.all([page.waitForEvent('download'), page.getByTestId('exporter-personne').click()]);
  expect(telechargement.suggestedFilename()).toMatch(new RegExp(`^donnees-.+-\\d{4}-\\d{2}-\\d{2}\\.json$`));
  const chemin = await telechargement.path();
  const texte = readFileSync(chemin, 'utf8');
  const donnees = JSON.parse(texte) as { login: string; compte: { login: string } };
  expect(donnees.login).toBe(login);
  expect(donnees.compte.login).toBe(login);
  expect(texte).not.toMatch(/"(hash|sel|iterations)"/);
  expect(erreurs).toEqual([]);
});
