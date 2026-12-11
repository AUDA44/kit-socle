import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ouvrirAvecApparence } from '../lot/app';
import { tacheCochee } from '../lot/routes';

// Performance à l'exécution : écran de mesure « #/vitrine/performance » (tâche S11 : tableau de 2 000 lignes,
// filtre, tri, défilement). Seuils dans package.json « controles.performance ». Lancé selon le choix du cadrage.
const { controles = {} } = JSON.parse(readFileSync('package.json', 'utf8'));
const seuils = { affichageMs: 1500, filtreMs: 300, tacheLongueMs: 200, ...(controles.seuilsPerformance ?? {}) };

test('Performance : liste de 2 000 lignes', async ({ page }) => {
  await ouvrirAvecApparence(page, 'glassy', 'sombre');
  const existe = await page.evaluate(
    () => (window as unknown as { __ROUTES__?: string[] }).__ROUTES__?.includes('/vitrine/performance') ?? false,
  );
  if (!existe && tacheCochee('S11') && controles.performance === 'lot') {
    throw new Error("S11 est cochée et la performance est contrôlée à chaque lot, mais l'écran #/vitrine/performance est absent.");
  }
  test.skip(!existe, "Écran #/vitrine/performance absent (créé par la tâche S11) : rien à mesurer pour l'instant.");

  await page.evaluate(() => {
    (window as unknown as { __longues: number[] }).__longues = [];
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => (window as unknown as { __longues: number[] }).__longues.push(e.duration)),
    ).observe({ type: 'longtask', buffered: true });
  });
  const debut = Date.now();
  await page.evaluate(() => (window.location.hash = '#/vitrine/performance'));
  await page.getByTestId('perf-ligne').nth(0).waitFor();
  const affichage = Date.now() - debut;

  const t0 = Date.now();
  await page.getByTestId('perf-filtre').fill('42');
  await page.getByTestId('perf-resultat').waitFor();
  const filtre = Date.now() - t0;
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(500);
  const plusLongue = Math.max(0, ...(await page.evaluate(() => (window as unknown as { __longues: number[] }).__longues)));

  test.info().annotations.push({
    type: 'mesures',
    description: `affichage ${affichage} ms · filtre ${filtre} ms · tâche la plus longue ${Math.round(plusLongue)} ms`,
  });
  expect(affichage, 'affichage initial').toBeLessThan(seuils.affichageMs);
  expect(filtre, 'filtre').toBeLessThan(seuils.filtreMs);
  expect(plusLongue, 'tâche bloquante la plus longue').toBeLessThan(seuils.tacheLongueMs);
});
