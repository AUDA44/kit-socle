import type { Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

/** Vrai si la tâche est cochée dans plan/PROGRESS.md. */
export function tacheCochee(id: string): boolean {
  return (
    existsSync('plan/PROGRESS.md') &&
    new RegExp(`^\\s*-\\s*\\[x\\]\\s*\\*\\*${id}\\*\\*`, 'im').test(readFileSync('plan/PROGRESS.md', 'utf8'))
  );
}

/**
 * Écrans à contrôler en fin de lot : l'application expose la liste des routes déclarées par les modules dans
 * `window.__ROUTES__` (tâche S01). Tant qu'elle n'existe pas, seul l'écran d'accueil est contrôlé.
 */
export async function routesDeLApplication(page: Page): Promise<string[]> {
  const exposees = await page.evaluate(() => (window as unknown as { __ROUTES__?: string[] }).__ROUTES__);
  if (!exposees && tacheCochee('S01')) {
    throw new Error("S01 est cochée mais window.__ROUTES__ est absent : les contrôles de fin de lot ne verraient que l'accueil.");
  }
  const routes = exposees ?? [];
  const sansParametre = routes.filter((r) => !r.includes(':')).map((r) => (r.startsWith('#') ? r : `#${r}`));
  return ['#/', ...sansParametre.filter((r) => r !== '#/')];
}
