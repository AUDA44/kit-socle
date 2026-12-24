// Installe le hook git pre-commit du kit (sans husky). Exécuté automatiquement par `npm install` (script « prepare »).
// - Sans dépôt git (.git absent) : message puis sortie 0 (rien à installer).
// - Idempotent : relancer le script ne change rien si le hook est déjà à jour.
// - Ne casse jamais l'installation : toute erreur est signalée mais la sortie reste 0.
// Le hook est du sh POSIX simple : Git for Windows l'exécute avec son propre sh.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MARQUEUR = '# kit-socle : hook pre-commit géré par tools/installer-hooks.mjs';

const MARQUEUR_PUSH = '# kit-socle : hook pre-push géré par tools/installer-hooks.mjs';

export const CONTENU_HOOK = `#!/bin/sh
${MARQUEUR}
# Refuse le commit si un garde-fou a changé sans validation, ou si un secret, une erreur de lint ou un défaut de format
# est trouvé dans les fichiers indexés. Les contrôles sont faits par tools/pre-commit.mjs (v24.6) : fichiers traités par
# paquets (Windows compris), un outil en panne n'est jamais présenté comme une détection, worktree sans node_modules
# signalé. Le contournement (--no-verify, core.hooksPath) demande toujours confirmation dans les listes blanches de l'agent.
if [ ! -f tools/pre-commit.mjs ]; then
  echo "COMMIT REFUSÉ : hook du kit v24.6 sur une branche plus ancienne (tools/pre-commit.mjs absent). Revenez sur la branche à jour, ou lancez « npm install » sur celle-ci." >&2
  exit 1
fi
exec node tools/pre-commit.mjs
`;

/** v24.7 : avertit avant un envoi que GitHub refusera (garde-fous non validés). Ne bloque jamais. */
export const CONTENU_PRE_PUSH = `#!/bin/sh
${MARQUEUR_PUSH}
[ -f tools/pre-push.mjs ] || exit 0
node tools/pre-push.mjs || true
exit 0
`;

/** Installe pre-push sauf si le projet en a déjà un autre (Git LFS par exemple), jamais remplacé. */
function installerPrePush(dossier) {
  const cible = join(dossier, 'pre-push');
  if (existsSync(cible) && !readFileSync(cible, 'utf8').includes(MARQUEUR_PUSH)) return;
  writeFileSync(cible, CONTENU_PRE_PUSH, { encoding: 'utf8', mode: 0o755 });
  chmodSync(cible, 0o755);
}

function dossierHooks(racine) {
  try {
    const chemin = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { cwd: racine, encoding: 'utf8' }).trim();
    if (chemin) return resolve(racine, chemin);
  } catch {
    // git absent du PATH ou dépôt illisible : repli sur le dossier standard.
  }
  return join(racine, '.git', 'hooks');
}

export function installerHooks(racine) {
  const resultat = installerPreCommit(racine);
  if (resultat.etat !== 'sans-depot') {
    try {
      installerPrePush(dossierHooks(racine));
    } catch {
      // Simple avertissement : son échec ne doit rien coûter au hook de commit, déjà installé.
    }
  }
  return resultat;
}

function installerPreCommit(racine) {
  if (!existsSync(join(racine, '.git'))) {
    return {
      etat: 'sans-depot',
      message:
        'Pas de dépôt git ici (.git absent) : hook pre-commit non installé. Il le sera au prochain « npm install » après « git init ».',
    };
  }
  const dossier = dossierHooks(racine);
  const cible = join(dossier, 'pre-commit');
  mkdirSync(dossier, { recursive: true });

  if (existsSync(cible)) {
    const actuel = readFileSync(cible, 'utf8');
    if (actuel === CONTENU_HOOK) {
      return { etat: 'deja-a-jour', message: 'Hook pre-commit déjà à jour.' };
    }
    if (!actuel.includes(MARQUEUR)) {
      renameSync(cible, `${cible}.sauvegarde`);
    }
  }
  writeFileSync(cible, CONTENU_HOOK, { encoding: 'utf8', mode: 0o755 });
  chmodSync(cible, 0o755);
  return { etat: 'installe', message: `Hook pre-commit installé : ${cible}` };
}

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(installerHooks(racine).message);
  } catch (erreur) {
    // L'installation des dépendances ne doit jamais échouer à cause du hook.
    console.warn(`Hook pre-commit non installé : ${erreur instanceof Error ? erreur.message : erreur}`);
  }
}
