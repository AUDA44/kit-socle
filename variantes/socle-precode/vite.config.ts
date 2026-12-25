/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath, URL } from 'node:url';
import { testsDeDuree } from './tools/tests-de-duree.mjs';

// Tests en parallèle (v24.7) : par défaut, Vitest laisse un cœur libre et n'en utilise donc qu'un sur une machine à deux cœurs
// (GitHub, sessions cloud). KIT_COEURS=1 revient à un seul (poste chargé, test instable à étudier).
const COEURS = Number(process.env.KIT_COEURS) || (availableParallelism() < 2 ? 1 : Math.max(2, availableParallelism() - 1));

// Tests qui mesurent une durée (v24.8) : après tous les autres et un par un, sinon la mesure dépend de ce qui tourne à côté.
const DUREES = testsDeDuree(fileURLToPath(new URL('.', import.meta.url)));
const projetDeDuree = (name: string, environment: 'node' | 'jsdom', motif: RegExp, groupOrder: number) => {
  const include = DUREES.filter((f) => motif.test(f));
  return include.length ? [{ extends: true as const, test: { name, environment, include, maxWorkers: 1, sequence: { groupOrder } } }] : [];
};

// L'application est livrée en UN seul fichier HTML ouvert en file:// depuis un dossier partagé.
// Tout (JS, CSS, polices, images) doit être inliné : aucun fetch de ressource locale.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
  resolve: {
    alias: {
      '@core': fileURLToPath(new URL('./src/core', import.meta.url)),
      '@modules': fileURLToPath(new URL('./src/modules', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 10_000,
    cssCodeSplit: false,
    reportCompressedSize: false,
  },
  test: {
    // Environnement par type de fichier (v24.2, leçon du terrain : jsdom recréé pour chaque fichier coûte ~40 % du temps
    // des tests de pure logique) : node pour les .test.ts et .test.mjs (règles, données, scripts), navigateur simulé
    // (jsdom) pour les .test.tsx (écrans). Un .test.ts qui touche au DOM (document, window, localStorage…) déclare
    // `// @vitest-environment jsdom` en tête ; `npm run tests:environnement` le repère et l'ajoute.
    projects: [
      {
        extends: true,
        test: {
          name: 'logique',
          environment: 'node',
          include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'tools/**/*.test.mjs'],
          exclude: [...configDefaults.exclude, ...DUREES],
        },
      },
      {
        extends: true,
        test: {
          name: 'ecrans',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          exclude: [...configDefaults.exclude, ...DUREES],
        },
      },
      ...projetDeDuree('durees-logique', 'node', /\.ts$/, 1),
      ...projetDeDuree('durees-ecrans', 'jsdom', /\.tsx$/, 2),
    ],
    globals: false,
    maxWorkers: COEURS,
    // Limite contre un blocage, pas une mesure : des tests créent de vrais dépôts git, lents sous Windows ou en parallèle.
    testTimeout: 30_000,
    // Socle précodé (variante V1) : registre complet installé avant chaque fichier de test.
    setupFiles: existsSync('src/testSetup.ts') ? ['src/testSetup.ts'] : [],
    // Couverture des règles métier : `npm run couverture`. Seul le code `domain/` des modules est mesuré.
    // Sans fichier domain (avant le cadrage), il n'y a rien à mesurer et le seuil ne bloque pas.
    // KIT_COUVERTURE=1 (posé par check:lot, v24.1) : mesure pendant le passage normal des tests, sans second passage.
    coverage: {
      enabled: process.env.KIT_COUVERTURE === '1',
      provider: 'v8',
      include: ['src/modules/**/domain/**/*.ts'],
      // Modules fournis par le kit (administration, qualité) hors du calcul : la couverture mesure les règles de l'application.
      exclude: ['**/*.test.ts', '**/*.test.tsx', '**/*.d.ts', 'src/modules/admin/**', 'src/modules/qualite/**'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
