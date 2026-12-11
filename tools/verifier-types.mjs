// Hook « PostToolUse » de Claude Code (déclaré dans .claude/settings.json), v24.
// Après chaque modification d'un fichier .ts ou .tsx, lance le typecheck incrémental (≈ 3 s) et renvoie à l'agent les
// erreurs du fichier touché, plus le nombre d'erreurs ailleurs. L'agent corrige tout de suite, au lieu de les découvrir
// au contrôle de la tâche. Ne bloque jamais : le fichier est déjà écrit, le hook ne fait qu'informer.
// Ignoré sans node_modules (worktree pas encore installé), au-delà de 30 s, ou si KIT_VERIF_TYPES=0.
// Côté GitHub Copilot, l'équivalent est une consigne (« npm run typecheck » après une modification de code).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estPrincipal } from './principal.mjs';

export const DELAI_MS = 30_000;
export const LIGNES_MAX = 15;

/** Racine où lancer tsc et chemin relatif du fichier, ou null si le fichier n'est pas concerné. */
export function cible(entree, racine) {
  if (!['Edit', 'Write', 'MultiEdit'].includes(entree.tool_name ?? '')) return null;
  const absolu = resolve(racine, String(entree.tool_input?.file_path ?? ''));
  const chemin = relative(racine, absolu).split(sep).join('/');
  if (!/\.tsx?$/i.test(chemin) || chemin.startsWith('..') || /(^|\/)node_modules\//i.test(chemin)) return null;
  // Construction parallèle (v17) : le typecheck tourne dans le worktree du Constructeur, pas dans le projet principal.
  const worktree = chemin.match(/^\.claude\/worktrees\/([^/]+)\/(.+)$/i);
  if (worktree) return { dossier: join(racine, '.claude', 'worktrees', worktree[1]), fichier: worktree[2] };
  return { dossier: racine, fichier: chemin };
}

/**
 * Message pour l'agent d'après la sortie de tsc (code de sortie non nul), ou null.
 * Seules les erreurs du fichier touché déclenchent un message : des erreurs anciennes ailleurs ne doivent pas
 * interrompre chaque modification (elles sont seulement comptées). Un échec sans erreur localisée (configuration,
 * option inconnue) est signalé, pour ne pas devenir lui-même une erreur silencieuse.
 */
export function resumer(sortie, fichier, plateforme = process.platform) {
  const brut = String(sortie).split(/\r?\n/);
  const erreurs = brut.filter((l) => /^\S.*\(\d+,\d+\): error TS\d+/.test(l)).map((l) => l.replace(/\\/g, '/'));
  if (!erreurs.length) {
    const motifs = brut.filter((l) => /error TS\d+/.test(l)).slice(0, 3);
    return [`Typecheck impossible après modification de ${fichier} (configuration ?) : lancer npm run typecheck.`, ...motifs].join('\n');
  }
  // Windows et macOS : la casse du chemin peut différer entre l'outil et la sortie de tsc.
  const casse = plateforme === 'win32' || plateforme === 'darwin' ? (t) => t.toLowerCase() : (t) => t;
  const prefixe = casse(`${fichier.replace(/\\/g, '/')}(`);
  const ici = erreurs.filter((l) => casse(l).startsWith(prefixe));
  if (!ici.length) return null;
  const ailleurs = erreurs.length - ici.length;
  const lignes = [`Typecheck après modification de ${fichier} : à corriger maintenant.`, ...ici.slice(0, LIGNES_MAX)];
  if (ici.length > LIGNES_MAX) lignes.push(`… et ${ici.length - LIGNES_MAX} autres dans ce fichier.`);
  if (ailleurs) lignes.push(`(${ailleurs} erreur(s) dans d'autres fichiers : npm run typecheck pour les voir.)`);
  return lignes.join('\n');
}

/**
 * Lance tsc dans le dossier ; null si rien à signaler ou typecheck impossible.
 * Le cache incrémental (tsBuildInfoFile de tsconfig.json) est partagé avec npm run typecheck : si les deux tournent
 * en même temps, le dernier écrit gagne ; le seul effet est un typecheck complet la fois suivante (risque accepté).
 */
export function verifier({ dossier, fichier }, executer = spawnSync) {
  const tsc = join(dossier, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!existsSync(tsc) || !existsSync(join(dossier, 'tsconfig.json'))) return null;
  const r = executer(process.execPath, [tsc, '--noEmit', '--pretty', 'false'], {
    cwd: dossier,
    encoding: 'utf8',
    timeout: DELAI_MS,
    windowsHide: true,
  });
  if (r.error || r.status === null) return null; // délai dépassé ou lancement impossible : ne pas gêner l'agent
  if (r.status === 0) return null;
  return resumer(`${r.stdout ?? ''}\n${r.stderr ?? ''}`, fichier);
}

if (estPrincipal(import.meta.url)) {
  if (process.env.KIT_VERIF_TYPES === '0') process.exit(0);
  try {
    const entree = JSON.parse(readFileSync(0, 'utf8') || '{}');
    const racine = process.env.CLAUDE_PROJECT_DIR ?? resolve(fileURLToPath(import.meta.url), '..', '..');
    const c = cible(entree, racine);
    const message = c && verifier(c);
    if (message) {
      // Code 2 après un outil : le message est transmis à l'agent, rien n'est annulé.
      console.error(message);
      process.exit(2);
    }
  } catch {
    // Hook d'information seulement : en cas d'incident, on laisse l'agent continuer (le contrôle de la tâche reste là).
  }
  process.exit(0);
}
