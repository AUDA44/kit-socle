import type { Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

// Même ouverture que tests/e2e/smoke.spec.ts : dist/<appFile> en file://.
export const appUrl = pathToFileURL(resolve('dist', JSON.parse(readFileSync('package.json', 'utf8')).appFile ?? 'Application.html')).href;

/** Pose l'apparence avant le chargement de la page (clé localStorage 'socle.apparence'). */
export async function ouvrirAvecApparence(
  page: Page,
  theme: string,
  mode: 'clair' | 'sombre',
  reglages: { decor: boolean; transparenceReduite: boolean } = { decor: true, transparenceReduite: false },
) {
  await page.addInitScript(
    ([t, m, r]) => {
      localStorage.setItem('socle.apparence', JSON.stringify({ theme: t, mode: m, ...r, themesAutorises: [], saisonsAuto: false }));
    },
    [theme, mode, reglages] as const,
  );
  // Socle précodé V1 : sans dossier partagé sous Playwright, l'application est contrôlée en mode démonstration
  // (connecté en administrateur, données fictives) ; la navigation par ancre conserve ce mode.
  // Animations d'apparition neutralisées : contrôles et captures portent sur l'état final des écrans.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${appUrl}#/demo`);
  // Coquille prête : menu latéral (écran large) ou barre d'en-tête (téléphone, tablette, v24.2).
  await page.locator('[data-testid="menu-lateral"], [data-testid="entete-mobile"]').first().waitFor();
  // Polices chargées et premier rendu stabilisé (démonstration amorcée en mémoire).
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}
