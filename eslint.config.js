// Configuration ESLint 9 (format plat). Règles recommandées sans typage (rapide) + garde-fous du kit.
// Portée : src, server, tools, tests, scripts (le reste est ignoré).
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';

const REGLES_SECURITE = [
  {
    selector: "CallExpression[callee.name='eval']",
    message: "eval() est interdit : il exécute du code arbitraire (risque d'injection).",
  },
  {
    selector: "NewExpression[callee.name='Function']",
    message: 'new Function() est interdit : il équivaut à eval().',
  },
  {
    selector: "CallExpression[callee.name='Function']",
    message: 'Function() est interdit : il équivaut à eval().',
  },
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'dangerouslySetInnerHTML est interdit : risque XSS. Utiliser du JSX ou assainir explicitement le contenu.',
  },
];

// Navigation externe interdite : l'application ne quitte jamais sa page (seules les ancres « #… » sont permises).
const GLOBAUX = '/^(window|document|globalThis|self)$/';
const HORS_ANCRE = (cle) => `:not([${cle}.type='Literal'][${cle}.value=/^#/])`;
const MESSAGE_NAVIGATION =
  "La navigation externe est interdite : seules les ancres internes (littéral commençant par '#') sont autorisées.";
const REGLES_NAVIGATION = [
  {
    selector: `CallExpression[callee.type='MemberExpression'][callee.object.name=${GLOBAUX}][callee.property.name='open']`,
    message: "window.open() est interdit : il ouvre une page externe. Aucune navigation hors de l'application.",
  },
  {
    selector: "CallExpression[callee.name='open']",
    message: "open() est interdit : il ouvre une page externe. Aucune navigation hors de l'application.",
  },
  {
    selector: `CallExpression[callee.property.name=/^(assign|replace)$/]:matches([callee.object.name='location'], [callee.object.type='MemberExpression'][callee.object.property.name='location'][callee.object.object.name=${GLOBAUX}])${HORS_ANCRE('arguments.0')}`,
    message: `location.assign() / location.replace() sont interdits sauf avec un littéral chaîne commençant par '#'. ${MESSAGE_NAVIGATION}`,
  },
  {
    selector: `AssignmentExpression:matches([left.name='location'], [left.type='MemberExpression'][left.property.name='href'][left.object.name='location'], [left.type='MemberExpression'][left.property.name='location'][left.object.name=${GLOBAUX}], [left.type='MemberExpression'][left.property.name='href'][left.object.type='MemberExpression'][left.object.property.name='location'][left.object.object.name=${GLOBAUX}])${HORS_ANCRE('right')}`,
    message: `Affecter location / location.href est interdit sauf avec un littéral chaîne commençant par '#'. ${MESSAGE_NAVIGATION}`,
  },
];

export default tseslint.config(
  {
    ignores: [
      'reports/**',
      '**/node_modules/**',
      'dist/**',
      'coverage/**',
      'test-results/**',
      'playwright-report/**',
      'docs/**',
      '.claude/worktrees/**',
      '.github/skills/**',
      '.claude/skills/**',
      'tests/e2e/__captures__/**',
      'src/core/themes/catalogue.genere.ts',
    ],
  },
  {
    files: ['{src,server,tools,tests,scripts}/**/*.{js,mjs,cjs,ts,tsx}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      jsxA11y.flatConfigs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-syntax': ['error', ...REGLES_SECURITE, ...REGLES_NAVIGATION],
    },
  },
  // Doit rester en dernier : désactive les règles de style en conflit avec Prettier.
  prettier,
);
