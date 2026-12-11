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
  await page.goto(appUrl);
  await page.getByTestId('app-title').waitFor();
}
