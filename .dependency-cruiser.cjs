/**
 * Frontières de l'architecture modulaire de Pilote (docs/ARCHITECTURE-MODULAIRE.md).
 * Exécuté par `npm run deps` (inclus dans `npm run check`) : toute violation fait échouer le build.
 */
module.exports = {
  forbidden: [
    {
      name: 'module-via-index-seulement',
      comment: "Un module n'importe un autre module que par sa porte d'entrée src/modules/<nom>/index.ts.",
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/[^/]+/.+',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/index\\.tsx?$'],
      },
    },
    {
      name: 'core-independant-des-modules',
      comment: 'Le socle (src/core) ne dépend d’aucun module. Seul src/modules/index.ts les assemble.',
      severity: 'error',
      from: { path: '^src/core/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'domaine-pur',
      comment: 'Les règles métier (domain/) sont pures : ni React, ni store, ni stockage, ni écrans.',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|core/[^/]+)/domain/' },
      to: {
        path: [
          '^src/(modules/[^/]+|core)/(ui|data|store|storage)/',
          '^src/core/(ui|app|storage|store|auth)/',
          'node_modules/(react|react-dom|zustand|framer-motion|exceljs)/',
        ],
      },
    },
    {
      name: 'ui-socle-sans-etat',
      comment: 'Les composants de base (src/core/ui) ne connaissent ni le store ni le stockage.',
      severity: 'error',
      from: { path: '^src/core/ui/' },
      to: { path: '^src/(core/(store|storage|auth|app)|modules)/' },
    },
    {
      name: 'ecriture-par-le-depot',
      comment: 'Seule la couche data/ d’un module (ou le socle) écrit via le dépôt ; jamais un écran.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/ui/' },
      to: { path: '^src/core/(storage|data/(fichiers|http|supabase|memoire))/' },
    },
    {
      name: 'pas-de-cycle',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '\\.test\\.tsx?$' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'default'] },
  },
};
