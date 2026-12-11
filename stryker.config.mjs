// Mutation testing des règles métier (domain/) : vérifie que les tests échouent quand le code est faussé.
// Lancé selon package.json « controles.mutation » (fin de lot, finition, ou à la demande par défaut : npm run mutation).
export default {
  testRunner: 'vitest',
  mutate: ['src/**/domain/**/*.ts', '!src/**/*.test.ts'],
  // Le rapport json est celui que lit le rapport qualité (score de mutation).
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  thresholds: { high: 85, low: 75, break: 70 },
  concurrency: 2,
  tempDirName: 'node_modules/.stryker-tmp',
};
