/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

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
    environment: 'jsdom',
    // Les tests des scripts (tools/*.test.mjs) déclarent `// @vitest-environment node`.
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'server/**/*.test.ts', 'tools/**/*.test.mjs'],
    globals: false,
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
