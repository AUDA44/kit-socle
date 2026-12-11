import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from '@playwright/test';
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
  for (const route of await routesDeLApplication(page)) {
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
