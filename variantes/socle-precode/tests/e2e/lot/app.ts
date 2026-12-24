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
  await page.evaluate(() => document.fonts.ready);
  await attendreRenduStable(page);
}

/**
 * Rendu stable (v24.7) : plus d'animation finie en cours, et mêmes couleurs et même hauteur de page sur cinq relevés espacés
 * de 100 ms. Une attente fixe mesurait parfois un écran encore en train de changer quand la machine était chargée.
 */
async function attendreRenduStable(page: Page) {
  await page.evaluate(async () => {
    const releve = () => {
      const enCours = document
        .getAnimations()
        .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
      const styles = [...document.querySelectorAll('html, body, main, h1, [data-testid="menu-lateral"]')].map((e) => {
        const s = getComputedStyle(e);
        return `${s.color} ${s.backgroundColor} ${s.opacity}`;
      });
      return enCours.length ? null : `${styles.join('|')} ${document.documentElement.scrollHeight}`;
    };
    let precedent: string | null = null;
    let identiques = 0;
    for (const fin = Date.now() + 8000; identiques < 4 && Date.now() < fin;) {
      await new Promise((ok) => setTimeout(ok, 100));
      const actuel = releve();
      identiques = actuel !== null && actuel === precedent ? identiques + 1 : 0;
      precedent = actuel;
    }
  });
}
