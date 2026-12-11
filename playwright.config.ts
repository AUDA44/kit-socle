import { defineConfig, devices } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

const FICHIER_NAVIGATEUR = 'node_modules/.cache/kit-socle/navigateur.txt';
function navigateurLocal(): string | undefined {
  const chemin = existsSync(FICHIER_NAVIGATEUR) ? readFileSync(FICHIER_NAVIGATEUR, 'utf8').trim() : '';
  return chemin && existsSync(chemin) ? chemin : undefined;
}

// Les tests E2E ouvrent dist/Pilote.html en file://, exactement comme un utilisateur
// depuis le dossier partagé. Lancer `npm run build` avant `npm run e2e`.
const navigateur = {
  ...devices['Desktop Chrome'],
  channel: process.env.PW_CHANNEL,
  // Navigateur du poste retenu par `npm run demarrer` quand le téléchargement de Chromium est impossible (proxy, cloud).
  launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH || navigateurLocal() },
};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  // Captures de référence : créées par le test si absentes (à committer), jamais écrasées sans `npm run captures:maj`.
  updateSnapshots: 'none',
  snapshotPathTemplate: '{testDir}/__captures__/{testFilePath}/{arg}-{platform}{ext}',
  reporter: [['list']],
  use: {
    trace: 'retain-on-failure',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  },
  // `npm run e2e` = projet chromium (sans les tests de lot) ; `npm run e2e:lot` = projet lot (accessibilité, captures).
  projects: [
    { name: 'chromium', testIgnore: ['**/lot/**', '**/perf/**'], use: navigateur },
    { name: 'perf', testMatch: '**/perf/**/*.perf.spec.ts', use: navigateur },
    { name: 'lot', testMatch: '**/lot/**/*.lot.spec.ts', use: navigateur },
  ],
});
