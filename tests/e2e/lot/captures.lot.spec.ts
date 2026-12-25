import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { devices, expect, test, type Page, type TestInfo } from '@playwright/test';
import { ouvrirAvecApparence } from './app';
import { routesDeLApplication } from './routes';

// Captures de référence de fin de lot, une série par système (-win32, -linux…).
// Référence absente : elle est créée (test réussi, annotation « à committer ») ; présente : comparaison.
// `npm run captures:maj` les met à jour volontairement après un changement visuel voulu.
const CAPTURES: Array<{ nom: string; theme: string; mode: 'clair' | 'sombre' }> = [
  { nom: 'classique-clair', theme: 'classique', mode: 'clair' },
  { nom: 'classique-sombre', theme: 'classique', mode: 'sombre' },
  { nom: 'glassy-sombre', theme: 'glassy', mode: 'sombre' },
];

// v24.8 : les références Linux viennent de GitHub ; une session cloud ou un autre poste Linux rend le texte autrement (2 à 6 %
// des pixels) et échouerait toujours. Elles se comparent donc sur GitHub seulement ; Windows et Mac gardent leur série.
test.beforeEach(() => {
  test.skip(
    process.platform === 'linux' && !process.env.CI && !process.env.KIT_CAPTURES,
    'Captures Linux : comparées et créées sur GitHub seulement.',
  );
});

for (const c of CAPTURES) {
  test(`Capture : ${c.nom}`, async ({ page }, info) => {
    await ouvrirAvecApparence(page, c.theme, c.mode);
    const reference = info.snapshotPath(`${c.nom}.png`);
    if (!existsSync(reference) && info.config.updateSnapshots !== 'all') {
      mkdirSync(dirname(reference), { recursive: true });
      await page.screenshot({
        path: reference,
        fullPage: true,
        animations: 'disabled',
        mask: [page.locator('time, [data-capture-masque]')],
      });
      info.annotations.push({ type: 'référence créée', description: `${reference} — à committer` });
      if (process.env.CI)
        throw new Error(
          `Capture de référence absente en intégration continue : ${reference} (créée dans l'artefact « qualite », à ajouter au dépôt).`,
        );
      return;
    }
    await expect(page).toHaveScreenshot(`${c.nom}.png`, {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
      // Dates et heures : balise <time> ou attribut data-capture-masque="" à poser sur tout contenu variable.
      mask: [page.locator('time, [data-capture-masque]')],
    });
  });
}

// Un écran par route déclarée par les modules (window.__ROUTES__), en thème Classique clair.
test('Captures : tous les écrans', async ({ page }, info) => {
  await ouvrirAvecApparence(page, 'classique', 'clair');
  const routes = await routesDeLApplication(page);
  // Limite proportionnelle au nombre d'écrans (v24.7) : fixe, elle finissait dépassée sur une grande application.
  test.setTimeout(60_000 + routes.length * 6_000);
  for (const route of routes) {
    if (route === '#/') continue; // déjà couvert ci-dessus
    await page.evaluate((r) => (window.location.hash = r), route);
    await page.waitForTimeout(200);
    const nom = `ecran-${route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.png`;
    const reference = info.snapshotPath(nom);
    const options = { fullPage: true, animations: 'disabled' as const, mask: [page.locator('time, [data-capture-masque]')] };
    if (!existsSync(reference) && info.config.updateSnapshots !== 'all') {
      mkdirSync(dirname(reference), { recursive: true });
      await page.screenshot({ path: reference, ...options });
      info.annotations.push({ type: 'référence créée', description: `${reference} — à committer` });
      if (process.env.CI) throw new Error(`Capture de référence absente en intégration continue : ${reference} (à ajouter au dépôt).`);
      continue;
    }
    await expect.soft(page).toHaveScreenshot(nom, { ...options, maxDiffPixelRatio: 0.01 });
  }
});

// Téléphone et tablette (v24.2) : accueil menu fermé et menu ouvert (tiroir), en thème Classique clair.
async function capturer(page: Page, info: TestInfo, nom: string) {
  const reference = info.snapshotPath(nom);
  const options = { animations: 'disabled' as const, scale: 'css' as const, mask: [page.locator('time, [data-capture-masque]')] };
  if (!existsSync(reference) && info.config.updateSnapshots !== 'all') {
    mkdirSync(dirname(reference), { recursive: true });
    await page.screenshot({ path: reference, ...options });
    info.annotations.push({ type: 'référence créée', description: `${reference} — à committer` });
    if (process.env.CI) throw new Error(`Capture de référence absente en intégration continue : ${reference} (à ajouter au dépôt).`);
    return;
  }
  await expect.soft(page).toHaveScreenshot(nom, { ...options, maxDiffPixelRatio: 0.01 });
}

test.describe('Captures : téléphone et tablette', () => {
  // Sans `defaultBrowserType` (interdit dans un groupe : il forcerait un autre processus de test).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { defaultBrowserType, ...telephone } = devices['Pixel 7'];
  test.use(telephone);
  for (const format of [
    { nom: 'telephone', largeur: 390, hauteur: 844 },
    { nom: 'tablette', largeur: 768, hauteur: 1024 },
  ]) {
    test.describe(format.nom, () => {
      test.use({ viewport: { width: format.largeur, height: format.hauteur } });
      test(`Capture : ${format.nom}, menu fermé puis ouvert`, async ({ page }, info) => {
        await ouvrirAvecApparence(page, 'classique', 'clair');
        await capturer(page, info, `${format.nom}-menu-ferme.png`);
        await page.getByTestId('ouvrir-menu').click();
        await page.getByTestId('menu-tiroir').waitFor();
        await capturer(page, info, `${format.nom}-menu-ouvert.png`);
      });
    });
  }
});
