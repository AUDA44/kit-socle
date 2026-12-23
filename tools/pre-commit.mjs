// Contrôles du commit (hook git pre-commit installé par tools/installer-hooks.mjs), v24.6.
// Remplace l'ancien script shell : mêmes contrôles, mais
//  - les fichiers sont passés aux outils par paquets (sous Windows, une ligne de commande dépasse vite 32 000
//    caractères et « xargs » ne le sait pas) ;
//  - un outil qui n'a pas pu tourner n'est jamais présenté comme une détection (« outil en panne » ≠ « secret trouvé ») ;
//  - dans un dossier de travail séparé (worktree) sans node_modules, les outils du dossier principal sont repris s'ils
//    sont à la même version (package-lock.json identique), sinon le message dit de lancer « npm ci » ;
//  - le premier commit d'une installation neuve (verrou absent de HEAD, identique au verrou du zip du kit rangé dans
//    .kit/) passe sans validation ; toute autre modification du verrou reste réservée à « npm run garde-fous:valider ».
// Aucune dépendance : seulement node et git.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lireZip } from './mettre-a-jour-kit.mjs';

export const VERROU = 'garde-fous.lock.json';
const MOTIF_ZIP = /^kit-socle-application-v\d+(?:\.\d+)*\.zip$/i;

/** Paquets de fichiers dont la ligne de commande reste sous `max` caractères (Windows : 32 767 en tout). */
export function paquets(fichiers, { max = 8000, parPaquet = 200 } = {}) {
  const liste = [];
  let courant = [];
  let longueur = 0;
  for (const f of fichiers) {
    const l = f.length + 3;
    if (courant.length && (longueur + l > max || courant.length >= parPaquet)) {
      liste.push(courant);
      courant = [];
      longueur = 0;
    }
    courant.push(f);
    longueur += l;
  }
  if (courant.length) liste.push(courant);
  return liste;
}

const git = (racine, args, options = {}) =>
  spawnSync('git', args, { cwd: racine, encoding: options.encoding ?? 'utf8', maxBuffer: 256 * 1024 * 1024 });

/** Fichiers indexés : ajoutés, copiés, modifiés, renommés (filtre ACMR), ou avec les suppressions (ACMRD). */
export function fichiersIndexes(racine, filtre = 'ACMR') {
  // --no-renames : un renommage compte comme une suppression plus un ajout (sinon « git mv » du verrou passerait inaperçu).
  const r = git(racine, ['diff', '--cached', '--name-only', '--no-renames', `--diff-filter=${filtre}`, '-z']);
  if (r.status !== 0) throw new Error(`git diff --cached a échoué : ${r.stderr}`);
  return r.stdout.split('\0').filter(Boolean);
}

/**
 * Le verrou indexé peut-il être committé ? (fonction pure, testée)
 * - verrou non indexé : oui ;
 * - validé par un humain (GARDE_FOUS_VALIDE=1, posé par garde-fous.mjs --valider) : oui ;
 * - installation neuve : le verrou n'existe pas dans HEAD (ou pas de HEAD) et il est identique, octet pour octet, au
 *   verrou du zip du kit rangé dans .kit/ (lui-même indexé dans ce commit) : oui ;
 * - sinon : non.
 */
export function decisionVerrou({
  indexe,
  valide,
  dansHead,
  contenuIndexe,
  contenuDuZip,
  supprime = false,
  dejaEuVerrou = false,
  kitDansHead = false,
}) {
  if (!indexe) return { ok: true };
  if (valide) return { ok: true };
  if (supprime) return { ok: false, message: 'garde-fous.lock.json ne se supprime pas : sans lui, plus aucun garde-fou n’est vérifié.' };
  // Installation neuve seulement : aucun commit (toutes branches) n'a jamais eu de verrou, HEAD ne contient encore aucun
  // fichier du kit, et le verrou est identique à celui du zip du kit rangé dans .kit/.
  if (!dansHead && !dejaEuVerrou && !kitDansHead && contenuDuZip !== null && contenuIndexe !== null && contenuIndexe.equals(contenuDuZip))
    return { ok: true, installation: true };
  return {
    ok: false,
    message:
      dansHead || dejaEuVerrou || kitDansHead
        ? 'garde-fous.lock.json ne se modifie que par une validation humaine (résumé « npm run garde-fous:resume », puis phrase dans le chat, demande de fusion GitHub ou « npm run garde-fous:valider »).'
        : 'garde-fous.lock.json arrive dans le dépôt sans correspondre au verrou du zip du kit rangé dans .kit/ : installation à refaire depuis le zip, ou validation humaine (« npm run garde-fous:valider »).',
  };
}

/** Verrou du zip du kit indexé dans .kit/ (un seul zip), ou null. */
function verrouDuZip(racine, indexes) {
  const zips = indexes.filter((f) => f.startsWith('.kit/') && MOTIF_ZIP.test(f.slice(5)));
  if (zips.length !== 1) return null;
  const r = git(racine, ['show', `:${zips[0]}`], { encoding: 'buffer' });
  if (r.status !== 0) return null;
  try {
    return lireZip(r.stdout).get(VERROU) ?? null;
  } catch {
    return null;
  }
}

function controlerVerrou(racine, indexes, tous, env) {
  const indexe = tous.includes(VERROU);
  if (!indexe) return decisionVerrou({ indexe });
  const dansHead = git(racine, ['cat-file', '-e', `HEAD:${VERROU}`]).status === 0;
  const lu = git(racine, ['show', `:${VERROU}`], { encoding: 'buffer' });
  const dejaEuVerrou = git(racine, ['log', '--all', '-1', '--format=%H', '--', VERROU]).stdout.trim() !== '';
  const kitDansHead = ['tools/garde-fous.mjs', 'AGENTS.md', 'tools/pre-commit.mjs'].some(
    (f) => git(racine, ['cat-file', '-e', `HEAD:${f}`]).status === 0,
  );
  return decisionVerrou({
    indexe,
    dejaEuVerrou,
    kitDansHead,
    supprime: !indexes.includes(VERROU),
    valide: env.GARDE_FOUS_VALIDE === '1',
    dansHead,
    contenuIndexe: lu.status === 0 ? lu.stdout : null,
    contenuDuZip: dansHead ? null : verrouDuZip(racine, indexes),
  });
}

/** Dossier principal d'un worktree (celui qui porte .git), ou null si on y est déjà. */
export function dossierPrincipal(racine) {
  const r = git(racine, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (r.status !== 0) return null;
  const commun = r.stdout.trim();
  const principal = dirname(isAbsolute(commun) ? commun : resolve(racine, commun));
  return resolve(principal) === resolve(racine) ? null : principal;
}

/**
 * Où prendre les outils (fonction testée) : node_modules de ce dossier ; sinon, dans un worktree, ceux du dossier
 * principal s'ils sont à la même version (package-lock.json identique). Rend { base } ou { erreur }.
 */
export function baseDesOutils(racine, principal = dossierPrincipal(racine)) {
  if (existsSync(join(racine, 'node_modules'))) return { base: racine };
  if (principal && existsSync(join(principal, 'node_modules'))) {
    const verrouNpm = (d) => (existsSync(join(d, 'package-lock.json')) ? readFileSync(join(d, 'package-lock.json')) : null);
    const ici = verrouNpm(racine);
    const la = verrouNpm(principal);
    if (ici && la && ici.equals(la)) return { base: principal, emprunte: true };
    return {
      erreur:
        'Outils de contrôle absents dans ce dossier de travail, et ceux du dossier principal ne sont pas à la même version : lancez « npm ci » ici (ou demandez-le à l’agent), puis recommencez.',
    };
  }
  return {
    erreur:
      'Outils de contrôle absents (pas de node_modules) : lancez « npm ci » (ou demandez-le à l’agent), puis recommencez. Le commit n’est pas en cause.',
  };
}

/** Script JavaScript d'un outil (bin du paquet), lancé par node : ni shell, ni fichier .cmd. */
function scriptOutil(base, paquet, nomBin = paquet) {
  try {
    const require = createRequire(join(base, 'package.json'));
    const chemin = require.resolve(`${paquet}/package.json`);
    const pkg = JSON.parse(readFileSync(chemin, 'utf8'));
    const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[nomBin];
    return bin ? join(dirname(chemin), bin) : null;
  } catch {
    return null;
  }
}

/**
 * Sens d'un code de sortie (fonction pure, testée) : 0 = rien trouvé ; codes « trouvé » propres à l'outil ; tout le
 * reste (signal, script introuvable, code inattendu) = l'outil n'a pas pu tourner.
 */
export function sens(outil, r) {
  if (r.error || r.status === null) return 'panne';
  if (r.status === 0) return 'ok';
  const trouve = { secretlint: [1], eslint: [1], prettier: [1] }[outil] ?? [];
  if (!trouve.includes(r.status)) return 'panne';
  // secretlint répond aussi 1 quand il plante : la sortie JSON dit s'il a vraiment trouvé quelque chose.
  if (outil === 'secretlint') {
    try {
      const resultats = JSON.parse(r.stdout);
      return resultats.some((f) => (f.messages ?? []).length > 0) ? 'trouve' : 'panne';
    } catch {
      return 'panne';
    }
  }
  return 'trouve';
}

const OUTILS = {
  secretlint: {
    titre: 'Recherche de secrets (secretlint)',
    args: ['--format', 'json'],
    filtre: () => true,
    trouve:
      'un secret potentiel (clé, jeton, mot de passe) est présent. Retirez-le du fichier (utilisez une variable d’environnement), refaites « git add » et recommencez.',
  },
  eslint: {
    titre: 'Analyse du code (eslint)',
    args: (base) => ['--cache', '--cache-location', join(base, 'node_modules/.cache/eslint'), '--no-warn-ignored'],
    filtre: (f) => /\.(ts|tsx|js|mjs)$/.test(f),
    trouve: 'erreurs ESLint dans les fichiers indexés. Corrigez-les (npm run lint), refaites « git add » et recommencez.',
  },
  prettier: {
    titre: 'Vérification du format (prettier)',
    args: ['--check', '--ignore-unknown'],
    filtre: () => true,
    trouve: 'fichiers mal formatés. Lancez « npm run format », refaites « git add » et recommencez.',
  },
};

function lancerOutil(racine, base, nom, fichiers, journal) {
  const outil = OUTILS[nom];
  const cibles = fichiers.filter(outil.filtre);
  if (!cibles.length) return 'ok';
  journal(`[pre-commit] ${outil.titre}…`);
  const script = scriptOutil(base, nom);
  if (!script) return { panne: `${nom} introuvable dans ${join(base, 'node_modules')}` };
  const args = typeof outil.args === 'function' ? outil.args(base) : outil.args;
  for (const paquet of paquets(cibles)) {
    // « ./ » devant chaque nom : un fichier nommé « --config=… » ne peut pas devenir une option de l'outil.
    const r = spawnSync(process.execPath, [script, ...args, ...paquet.map((f) => `./${f}`)], {
      cwd: racine,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      shell: false,
    });
    const s = sens(nom, r);
    if (s === 'trouve') {
      if (nom === 'secretlint') {
        for (const f of JSON.parse(r.stdout)) for (const m of f.messages ?? []) journal(`  ${f.filePath} : ${m.message}`);
      } else journal(`${r.stdout ?? ''}${r.stderr ?? ''}`.trim());
      return { trouve: outil.trouve };
    }
    if (s === 'panne')
      return {
        panne: `${nom} n’a pas pu tourner (code ${r.status ?? r.signal ?? r.error?.code}) : ${String(r.stderr || r.error?.message || '')
          .trim()
          .split('\n')
          .slice(0, 3)
          .join(' ')}`,
      };
  }
  return 'ok';
}

/** Tous les contrôles ; rend le code de sortie du hook. */
export function controler(racine = process.cwd(), { env = process.env, journal = console.log, erreur = console.error } = {}) {
  // Les suppressions comptent pour les garde-fous (retirer un outil protégé ou le verrou est une modification) ; les
  // outils de lint ne voient que les fichiers présents.
  const tous = fichiersIndexes(racine, 'ACMRD');
  if (!tous.length) return 0;
  const indexes = fichiersIndexes(racine);

  journal('[pre-commit] Garde-fous (verrou des contrôles)…');
  const verrou = controlerVerrou(racine, indexes, tous, env);
  if (!verrou.ok) {
    erreur(`\nCOMMIT REFUSÉ : ${verrou.message}`);
    return 1;
  }
  if (verrou.installation) journal('[pre-commit] Installation neuve : verrou identique à celui du zip du kit.');
  const gf = spawnSync(process.execPath, [join(racine, 'tools/garde-fous.mjs')], { cwd: racine, stdio: 'inherit', env });
  if (gf.status !== 0) {
    erreur(
      gf.status === 1
        ? '\nCOMMIT REFUSÉ : un garde-fou (script, configuration, seuil, outil, liste blanche) a changé sans demande dans plan/GARDE-FOUS.md.'
        : `\nCOMMIT REFUSÉ : le contrôle des garde-fous n’a pas pu tourner (code ${gf.status ?? gf.signal}). Ce n’est pas une détection : relancez, ou lancez « npm run garde-fous » pour voir l’erreur.`,
    );
    return 1;
  }

  // Les outils lisent le disque : chaque fichier contrôlé doit y être tel qu'il est indexé (sinon un fichier corrigé
  // après « git add », ou supprimé, ferait passer la version indexée sans contrôle).
  const ecartDisque = git(racine, ['diff', '--name-only', '--no-renames', '-z'])
    .stdout.split('\0')
    .filter((f) => f && indexes.includes(f));
  if (ecartDisque.length) {
    erreur(
      `\nCOMMIT REFUSÉ : ${ecartDisque.length} fichier(s) indexé(s) différent(s) sur le disque (modifié(s) ou supprimé(s) après « git add ») : ${ecartDisque.slice(0, 5).join(', ')}${ecartDisque.length > 5 ? ' …' : ''}. Refaites « git add » (ou retirez-les de l'index), puis recommencez.`,
    );
    return 1;
  }

  const outils = baseDesOutils(racine);
  if (outils.erreur) {
    erreur(`\nCOMMIT REFUSÉ (outil indisponible, pas une détection) : ${outils.erreur}`);
    return 1;
  }
  if (outils.emprunte) journal(`[pre-commit] Outils repris du dossier principal (${outils.base}), même version.`);
  for (const nom of ['secretlint', 'eslint', 'prettier']) {
    const r = lancerOutil(racine, outils.base, nom, indexes, journal);
    if (r === 'ok') continue;
    if (r.trouve) erreur(`\nCOMMIT REFUSÉ : ${r.trouve}`);
    else
      erreur(
        `\nCOMMIT REFUSÉ (outil en panne, pas une détection) : ${r.panne}.\nRelancez « npm ci » si le problème persiste, puis recommencez.`,
      );
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(controler());
