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

export const CONTENU_HOOK = `#!/bin/sh
${MARQUEUR}
# Refuse le commit si un secret, une erreur de lint ou un défaut de format est trouvé dans les fichiers indexés.
# Le contournement (--no-verify, core.hooksPath) demande toujours confirmation dans les listes blanches de l'agent.

LISTE=$(mktemp) || exit 1
trap 'rm -f "$LISTE" "$LISTE.code"' EXIT

# Fichiers ajoutés, copiés ou modifiés, séparés par des caractères NUL (noms avec espaces acceptés).
git diff --cached --name-only --diff-filter=ACMR -z > "$LISTE"
if [ ! -s "$LISTE" ]; then
  exit 0
fi

echo "[pre-commit] Garde-fous (verrou des contrôles)..."
# Le premier commit du dépôt (création du projet) embarque le verrou initial : seuls les commits suivants sont contrôlés.
if git rev-parse --verify HEAD >/dev/null 2>&1 && tr '\\0' '\\n' < "$LISTE" | grep -qx 'garde-fous.lock.json' && [ "$GARDE_FOUS_VALIDE" != "1" ]; then
  echo ""
  echo "COMMIT REFUSÉ : garde-fous.lock.json ne se modifie que par « npm run garde-fous:valider », lancé par un humain."
  exit 1
fi
if ! node tools/garde-fous.mjs; then
  echo ""
  echo "COMMIT REFUSÉ : un garde-fou (script, configuration, seuil, outil, liste blanche) a changé sans demande dans plan/GARDE-FOUS.md."
  exit 1
fi

echo "[pre-commit] Recherche de secrets (secretlint)..."
if ! xargs -0 npx --no-install secretlint < "$LISTE"; then
  echo ""
  echo "COMMIT REFUSÉ : un secret potentiel (clé, jeton, mot de passe) est présent dans les fichiers indexés."
  echo "Retirez-le du fichier (utilisez une variable d'environnement), puis refaites « git add » et recommencez."
  exit 1
fi

# Fichiers de code indexés (ts, tsx, js, mjs), toujours séparés par NUL.
tr '\\0' '\\n' < "$LISTE" | grep -E '\\.(ts|tsx|js|mjs)$' | tr '\\n' '\\0' > "$LISTE.code"

if [ -s "$LISTE.code" ]; then
  echo "[pre-commit] Analyse du code (eslint)..."
  if ! xargs -0 npx --no-install eslint --cache --cache-location node_modules/.cache/eslint --no-warn-ignored < "$LISTE.code"; then
    echo ""
    echo "COMMIT REFUSÉ : erreurs ESLint dans les fichiers indexés. Corrigez-les (npm run lint), refaites « git add » et recommencez."
    exit 1
  fi
fi

echo "[pre-commit] Vérification du format (prettier)..."
if ! xargs -0 npx --no-install prettier --check --ignore-unknown < "$LISTE"; then
  echo ""
  echo "COMMIT REFUSÉ : fichiers mal formatés. Lancez « npm run format », refaites « git add » et recommencez."
  exit 1
fi

exit 0
`;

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
