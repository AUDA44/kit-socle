import { expect, test, type Page } from '@playwright/test';
import type { FastifyInstance } from 'fastify';
import { construireApp } from '../../server/app';
import { ouvrirBase } from '../../server/base';

// Variante V2 : l'application construite (dist/) est servie par le vrai serveur, base SQLite en mémoire.
// Lancer `npm run build` avant `npm run e2e`.
let serveur: FastifyInstance;
let url: string;

test.beforeAll(async () => {
  serveur = await construireApp({ db: ouvrirBase(':memory:'), dossierStatique: 'dist' });
  url = await serveur.listen({ port: 0, host: '127.0.0.1' });
});
test.afterAll(async () => {
  await serveur.close();
});

function surveillerErreurs(page: Page): string[] {
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(m.text());
  });
  return erreurs;
}

test.describe.configure({ mode: 'serial' });

test('Installation sur le serveur : projet, administrateur, compte de secours, application', async ({ page }) => {
  const erreurs = surveillerErreurs(page);
  await page.goto(url);
  await expect(page.getByTestId('assistant-initialisation')).toBeVisible();
  await page.getByTestId('champ-code-projet').fill('ALPHA');
  await page.getByTestId('champ-nom-projet').fill('Projet Alpha');
  await page.getByTestId('bouton-initialiser').click();

  await expect(page.getByTestId('page-premier-administrateur')).toBeVisible();
  await page.getByTestId('champ-admin-nom').fill('Marie Martin');
  await page.getByTestId('champ-admin-identifiant').fill('marie');
  await page.getByTestId('champ-admin-mot-de-passe').fill('MotDePasse-2026');
  await page.getByTestId('champ-admin-confirmation').fill('MotDePasse-2026');
  await page.getByTestId('creer-administrateur').click();

  await expect(page.getByTestId('page-compte-secours')).toBeVisible();
  await page.getByTestId('continuer-apres-compte-secours').click();
  await expect(page.getByTestId('menu-lateral')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('Connexion vérifiée par le serveur, session conservée au rechargement', async ({ page }) => {
  const erreurs = surveillerErreurs(page);
  await page.goto(url);
  await expect(page.getByTestId('page-connexion')).toBeVisible();
  await expect(page.getByTestId('dossier-autorise')).toHaveCount(0);
  await page.getByTestId('champ-identifiant').fill('marie');
  await page.getByTestId('champ-mot-de-passe').fill('mauvais-mot');
  await page.getByTestId('bouton-connexion').click();
  await expect(page.getByTestId('erreur-connexion')).toBeVisible();
  await page.getByTestId('champ-mot-de-passe').fill('MotDePasse-2026');
  await page.getByTestId('bouton-connexion').click();
  await expect(page.getByTestId('menu-lateral')).toBeVisible();
  await page.getByTestId('nav-admin').click();
  await expect(page.getByTestId('page-admin')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('menu-lateral')).toBeVisible();
  // L'échec de connexion volontaire ci-dessus produit une réponse 401 (journalisée par le navigateur).
  expect(erreurs.filter((e) => !/401/.test(e))).toEqual([]);
});

test('Politique de sécurité : connexions limitées au serveur, aucun script injecté', async ({ page }) => {
  await page.goto(url);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'self'");
  const resultat = await page.evaluate(async () => {
    let externe = 'autorisé';
    try {
      await fetch('https://example.com/');
    } catch {
      externe = 'bloqué';
    }
    const serveur = (await fetch('/api/sante')).ok;
    const s = document.createElement('script');
    s.textContent = 'window.__injecte = true';
    document.head.appendChild(s);
    return { externe, serveur, injecte: (window as unknown as { __injecte?: boolean }).__injecte === true };
  });
  expect(resultat).toEqual({ externe: 'bloqué', serveur: true, injecte: false });
});
