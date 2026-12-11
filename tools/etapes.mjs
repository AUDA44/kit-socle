// Preuve des contrôles passés (v21) : le contrôle complet (`check:all`, premier maillon de `check:lot`) écrit
// `reports/etapes.json` quand il réussit. Le rapport qualité ne marque « conforme » un contrôle de cette liste que si
// la preuve correspond à l'état actuel du code (même commit, mêmes modifications non commitées, mêmes fichiers nouveaux).
// Limite assumée : un fichier écrit à la main peut imiter cette preuve (outil d'équipe, pas une signature).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const FICHIER_ETAPES = join('reports', 'etapes.json');

/** Étapes prouvées par un `check:all` réussi (scripts `check` puis `e2e`). */
export const ETAPES_CHECK_ALL = [
  'garde-fous',
  'typecheck',
  'deps',
  'lint',
  'format',
  'secrets',
  'test',
  'build',
  'tracabilite',
  'skills',
  'e2e',
];

const git = (racine, args) => {
  try {
    return execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};

/** Empreinte de l'état du code : commit et modifications non commitées des fichiers suivis. `null` hors git. */
export function empreinteCode(racine = '.') {
  const commit = git(racine, ['rev-parse', 'HEAD'])?.trim();
  if (!commit) return null;
  const diff = git(racine, ['diff', 'HEAD', '--', '.', ':(exclude)reports', ':(exclude)docs/conformite']) ?? '';
  // Fichiers non suivis (nouveaux, pas encore ajoutés) : leur liste et leur contenu comptent aussi.
  const nouveaux = (
    git(racine, ['ls-files', '--others', '--exclude-standard', '--', '.', ':(exclude)reports', ':(exclude)docs/conformite']) ?? ''
  )
    .split('\n')
    .filter(Boolean)
    .sort();
  const hash = createHash('sha256').update(diff);
  for (const f of nouveaux) {
    hash.update(`\0${f}\0`);
    try {
      hash.update(readFileSync(join(racine, f)));
    } catch {
      // fichier disparu entre-temps : son nom suffit
    }
  }
  return { commit, modifications: hash.digest('hex') };
}

export function noterEtapes(racine = '.', etapes = ETAPES_CHECK_ALL) {
  const empreinte = empreinteCode(racine);
  if (!empreinte) return;
  const fichier = join(racine, FICHIER_ETAPES);
  mkdirSync(dirname(fichier), { recursive: true });
  writeFileSync(fichier, `${JSON.stringify({ ...empreinte, date: new Date().toISOString(), etapes }, null, 2)}\n`);
}

/** Étapes prouvées pour l'état actuel du code (ensemble vide si la preuve manque ou date d'un autre état). */
export function etapesProuvees(racine = '.') {
  const fichier = join(racine, FICHIER_ETAPES);
  if (!existsSync(fichier)) return new Set();
  try {
    const note = JSON.parse(readFileSync(fichier, 'utf8'));
    const actuel = empreinteCode(racine);
    if (!actuel || note.commit !== actuel.commit || note.modifications !== actuel.modifications) return new Set();
    return new Set(Array.isArray(note.etapes) ? note.etapes : []);
  } catch {
    return new Set();
  }
}
