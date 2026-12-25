import { execFileSync } from 'node:child_process';

/** Fichiers qui changent l'aspect des thèmes. */
const FICHIERS_DE_THEME = [
  'src/core/themes',
  'src/core/ui',
  'src/core/app/ThemeProvider.tsx',
  'src/styles',
  'src/index.css',
  'tailwind.config.ts',
  'postcss.config.js',
];

/**
 * Vrai si l'accueil doit être contrôlé dans tous les thèmes : sur GitHub, en finition, au déploiement et avec
 * `check:lot -- --forcer` (KIT_TOUS_THEMES=1), ou si un fichier de thème a changé (commité ou non) depuis origin/main ou depuis
 * le début du lot (étiquette lot-<N>-debut : le lot peut être déjà envoyé). En cas de doute : tous.
 */
export function tousLesThemes(): boolean {
  if (process.env.CI || process.env.KIT_TOUS_THEMES === '1') return true;
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const debutDuLot = () => {
    try {
      return [git('describe', '--tags', '--abbrev=0', '--match', 'lot-*-debut')];
    } catch {
      return [];
    }
  };
  try {
    return (
      ['origin/main', ...debutDuLot()].some((base) => git('diff', '--name-only', base, '--', ...FICHIERS_DE_THEME) !== '') ||
      git('ls-files', '--others', '--exclude-standard', '--', ...FICHIERS_DE_THEME) !== ''
    );
  } catch {
    return true;
  }
}
