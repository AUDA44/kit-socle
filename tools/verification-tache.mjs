// Vérification de fin de tâche : choisit entre la vérification rapide et la vérification complète.
// `npm run check:tache` → lance `check:rapide`, ou `check:all` si la tâche est risquée ou si la cadence est atteinte.
// - Base de comparaison : le dernier contrôle complet RÉUSSI (commit noté). Les fichiers modifiés depuis ce commit,
//   commités ou non, comptent : une zone sensible reste « due » tant qu'un contrôle complet n'a pas réussi.
// - Risque : zone sensible (socle, comptes et droits, serveur, base, dépendances, configuration, outils, garde-fous,
//   scénarios E2E…) ou plus de SEUIL_FICHIERS fichiers modifiés.
// - Cadence : CADENCE commits ou plus depuis le dernier contrôle complet.
// - `--complet` force la vérification complète (S00 et tâches du socle à construire, doute). C'est aussi le premier maillon de `check:lot`.
// - `--couverture` (check:lot, v24.1) : avec le contrôle complet, les tests unitaires mesurent aussi la couverture du domaine
//   (une seule exécution) ; échoue si la mesure n'a pas été produite.
// La note (node_modules/.cache, hors dépôt) n'est écrite que par cet outil, après un `check:all` réussi.
// En cas de doute (git illisible, aucune note, historique réécrit ou revenu en arrière), la vérification complète est choisie.
import { execFileSync, spawnSync } from 'node:child_process';
import { noterEtapes } from './etapes.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FICHIER_VERROU, PROTEGES } from './garde-fous.mjs';
import { estPrincipal } from './principal.mjs';

export const CADENCE = 5;
export const SEUIL_FICHIERS = 20;
export const FICHIER_NOTE = join('node_modules', '.cache', 'kit-socle', 'controle-complet.json');
/** Note du contrôle de lot (tools/controle-lot.mjs), effacée ici dès qu'un contrôle échoue (v24.7). */
export const NOTE_LOT = join('node_modules', '.cache', 'kit-socle', 'controle-lot.json');
const OPTIONS = ['--complet', '--couverture'];
export const RESUME_COUVERTURE = join('coverage', 'coverage-summary.json');

/** Zones sensibles : [motif sur le chemin relatif au projet, raison affichée]. */
export const ZONES_SENSIBLES = [
  [/^src\/core\//, 'socle (stockage, comptes, coquille, outils partagés)'],
  [/^src\/modules\/admin\//, 'administration : comptes, rôles, purge'],
  [/^src\/demo\//, 'données et comptes de démonstration'],
  [/^server\//, 'serveur de l’application (V2)'],
  [/^supabase\//, 'base Supabase : migrations, politiques (V3)'],
  [/^package(-lock)?\.json$/, 'dépendances ou scripts'],
  [
    /^(tsconfig\.json|vite\.config\.ts|playwright\.config\.ts|eslint\.config\.js|postcss\.config\.js|tailwind\.config\.ts|index\.html|\.dependency-cruiser\.cjs)$/,
    'configuration de construction ou de test',
  ],
  [/^(tools|scripts|deploiement)\//, 'outils, scripts ou déploiement'],
  [/^\.(github|claude|vscode|devcontainer)\//, 'consignes, listes blanches, CI ou conteneur'],
  // Un parcours de l'application (tests/e2e/<nom>.spec.ts) n'est pas ici : il est lancé lui-même (v24.7, voir parcoursTouches).
  [/^tests\/(?!e2e\/(?!(?:smoke|rgpd|serveur|supabase)\.)[^/]+\.spec\.ts$)/, 'tests partagés : parcours du socle, tests de lot, doublures'],
  [/^src\/(main\.tsx|testSetup\.ts|modules\/index\.ts)$/, 'point d’entrée ou registre des modules'],
];

/** Mots qui signalent un fichier de comptes, droits ou accès (singulier, sans accent). */
export const MOTS_DROITS = new Set([
  'droit',
  'permission',
  'acces',
  'role',
  'profil',
  'compte',
  'utilisateur',
  'administrateur',
  'admin',
  'habilitation',
  'autorisation',
  'privilege',
  'visibilite',
  'policy',
  'rls',
  'auth',
  'authentification',
  'motdepasse',
  'mdp',
]);

/** Mots du nom de fichier, en minuscules et sans accent : séparateurs et casse chameau (gestionUtilisateurs → gestion, utilisateurs). */
export function motsDuNom(chemin) {
  const nom = (chemin.split('/').pop() ?? '').replace(/\.[^.]+$/, '');
  return nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((m) => m.toLowerCase());
}

/** Forme du dictionnaire : le mot tel quel ou au singulier (droits → droit, policies → policy), sinon null. */
function motDeDroits(mot) {
  for (const forme of [mot, mot.replace(/s$/, ''), mot.replace(/ies$/, 'y')]) if (MOTS_DROITS.has(forme)) return forme;
  return null;
}

/** Fichier de code (ts, tsx, sql) dont le nom, ou celui de son module, parle de comptes, droits ou accès (« compte rendu » exclu). */
export function estFichierDeDroits(chemin) {
  if (!/\.(ts|tsx|sql)$/.test(chemin)) return false;
  const module = /^src\/modules\/([^/]+)\//.exec(chemin)?.[1];
  return [chemin, ...(module ? [module] : [])].some((nom) => contientMotDeDroits(motsDuNom(nom)));
}

function contientMotDeDroits(mots) {
  return mots.some((m, i) => {
    const forme = motDeDroits(m);
    return forme !== null && !(forme === 'compte' && /^rendus?$/.test(mots[i + 1] ?? ''));
  });
}

/** Vrai si le chemin est un garde-fou de tools/garde-fous.mjs (même liste, une seule source de vérité). */
export function estProtege(chemin) {
  if (chemin === FICHIER_VERROU) return true;
  return PROTEGES.some((p) => {
    const cible = p.split('#')[0];
    return cible.endsWith('/') ? chemin.startsWith(cible) : chemin === cible;
  });
}

/** Parcours de l'application modifiés : lancés tels quels après la vérification rapide (v24.7), au lieu de tout relancer. */
export const parcoursTouches = (fichiers) => fichiers.filter((f) => /^tests\/e2e\/[^/]+\.spec\.ts$/.test(f));

/** Raisons de risque pour une liste de fichiers modifiés (vide = tâche ordinaire). */
export function evaluerRisque(fichiers) {
  const raisons = [];
  const resume = (liste) => `${liste.slice(0, 3).join(', ')}${liste.length > 3 ? '…' : ''}`;
  for (const [motif, raison] of ZONES_SENSIBLES) {
    const touches = fichiers.filter((f) => motif.test(f));
    if (touches.length) raisons.push(`${raison} : ${resume(touches)}`);
  }
  const droits = fichiers.filter((f) => estFichierDeDroits(f) && !ZONES_SENSIBLES.some(([motif]) => motif.test(f)));
  if (droits.length) raisons.push(`comptes, droits et accès : ${resume(droits)}`);
  const proteges = fichiers.filter((f) => estProtege(f) && !ZONES_SENSIBLES.some(([motif]) => motif.test(f)));
  if (proteges.length) raisons.push(`garde-fous : ${resume(proteges)}`);
  if (fichiers.length > SEUIL_FICHIERS) raisons.push(`modification étendue : ${fichiers.length} fichiers`);
  return raisons;
}

/**
 * Décision : { complet, raisons }.
 * etat = { fichiers, commitsDepuisComplet } ; fichiers ou commitsDepuisComplet à null = état incertain → complet.
 */
export function decider({ fichiers, commitsDepuisComplet, force = false, incertitude = null, existe = () => true }) {
  if (force) return { complet: true, raisons: ['vérification complète demandée (--complet)'] };
  if (incertitude) return { complet: true, raisons: [incertitude] };
  const raisons = evaluerRisque(fichiers ?? []);
  // Un parcours supprimé ne peut plus être lancé : seul le contrôle complet dit ce qu'il ne couvre plus.
  const retires = parcoursTouches(fichiers ?? []).filter((f) => !existe(f));
  if (retires.length) raisons.push(`parcours supprimé : ${retires.join(', ')}`);
  if (commitsDepuisComplet >= CADENCE)
    raisons.push(`${commitsDepuisComplet} commits depuis le dernier contrôle complet (cadence : ${CADENCE})`);
  return { complet: raisons.length > 0, raisons };
}

function git(args, racine) {
  return execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

function lireNote(racine) {
  try {
    return JSON.parse(readFileSync(join(racine, FICHIER_NOTE), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Arbre git de l'état de travail du projet (fichiers non commités compris), via un index temporaire :
 * l'index du projet n'est pas touché. null si impossible (la note retombe alors sur le commit).
 */
export function arbreDeTravail(racine) {
  const dossier = mkdtempSync(join(tmpdir(), 'check-tache-'));
  const env = { ...process.env, GIT_INDEX_FILE: join(dossier, 'index') };
  try {
    const options = { cwd: racine, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] };
    execFileSync('git', ['read-tree', 'HEAD'], options);
    execFileSync('git', ['add', '-A', '.'], options);
    return execFileSync('git', ['write-tree'], options).trim();
  } catch {
    return null;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** État à noter, relevé AVANT le contrôle : un fichier modifié pendant le contrôle ne passe pas pour vérifié. */
function releverEtat(racine) {
  try {
    return { commit: git(['rev-parse', 'HEAD'], racine).trim(), arbre: arbreDeTravail(racine) };
  } catch {
    return null; // Sans git ou sans commit : rien à noter, la prochaine vérification sera complète.
  }
}

function noterControleComplet(racine, etat) {
  if (!etat) return;
  try {
    const { commit, arbre } = etat;
    const chemin = join(racine, FICHIER_NOTE);
    mkdirSync(dirname(chemin), { recursive: true });
    writeFileSync(chemin, JSON.stringify({ commit, arbre, date: new Date().toISOString() }, null, 2));
  } catch {
    // Sans git ou sans commit : rien à noter, la prochaine vérification sera complète.
  }
}

/**
 * État du projet depuis le dernier contrôle complet : { fichiers, commitsDepuisComplet } ou { incertitude }.
 * Chemins relatifs au dossier du projet (--relative), même s'il est un sous-dossier du dépôt git.
 * Sortie séparée par NUL (-z) : noms accentués ou avec espaces lus tels quels.
 * --no-renames : un fichier déplacé compte pour son ancien et son nouveau chemin.
 */
export function etatDepuisControleComplet(racine, note = lireNote(racine)) {
  try {
    git(['rev-parse', '--verify', 'HEAD'], racine);
  } catch {
    return { incertitude: 'état git illisible ou dépôt sans commit' };
  }
  if (!/^[0-9a-f]{40,64}$/.test(note?.commit ?? '')) return { incertitude: 'aucun contrôle complet noté sur ce poste' };
  try {
    git(['merge-base', '--is-ancestor', note.commit, 'HEAD'], racine);
  } catch {
    return { incertitude: 'historique réécrit ou revenu en arrière depuis le dernier contrôle complet' };
  }
  try {
    // Base : l'arbre réellement vérifié (fichiers non commités au moment du contrôle compris), sinon le commit noté.
    let base = note.commit;
    if (/^[0-9a-f]{40,64}$/.test(note.arbre ?? '')) {
      try {
        git(['cat-file', '-e', `${note.arbre}^{tree}`], racine);
        base = note.arbre;
      } catch {
        // Arbre nettoyé par git gc : repli sur le commit noté (plus de fichiers comptés, jamais moins).
      }
    }
    // Comparaison d'arbre à arbre : l'état vérifié et l'état actuel (fichiers non suivis compris, ignorés exclus).
    const actuel = arbreDeTravail(racine);
    if (!actuel) return { incertitude: 'état git illisible' };
    const fichiers = git(['diff', '--name-only', '--no-renames', '--relative', '-z', base, actuel], racine).split('\0').filter(Boolean);
    const commitsDepuisComplet = Number(git(['rev-list', '--count', `${note.commit}..HEAD`], racine).trim());
    return { fichiers, commitsDepuisComplet };
  } catch {
    return { incertitude: 'état git illisible' };
  }
}

const lancerNpm = (racine, script, env = {}) => {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const resultat = spawnSync(npm, ['run', script], {
    cwd: racine,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...env },
  });
  if (resultat.error) console.error(`[check:tache] Impossible de lancer « npm run ${script} » : ${resultat.error.message}`);
  return resultat.status ?? 1;
};

/** Tests liés aux fichiers modifiés depuis un commit (commités ou non) : remplace « vitest --changed HEAD » de check:rapide. */
const lancerTestsDepuis = (racine, commit) => {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const resultat = spawnSync(npx, ['vitest', 'run', '--changed', commit, '--passWithNoTests'], {
    cwd: racine,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (resultat.error) console.error(`[check:tache] Impossible de lancer vitest : ${resultat.error.message}`);
  return resultat.status ?? 1;
};

/** Construit l'application puis lance seulement ces parcours (sans shell : les noms de fichiers restent des arguments). */
const lancerParcours = (racine, parcours) => {
  const code = lancerNpm(racine, 'build');
  if (code !== 0) return code;
  const cli = join(racine, 'node_modules', '@playwright', 'test', 'cli.js');
  // Playwright lit ces arguments comme des expressions régulières : les points sont neutralisés.
  const motifs = parcours.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return spawnSync(process.execPath, [cli, 'test', '--project=chromium', ...motifs], { cwd: racine, stdio: 'inherit' }).status ?? 1;
};

/** Vrai si check:rapide est celui du kit : check:statique, puis les tests liés. */
export function rapideStandard(racine) {
  try {
    const { scripts } = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8'));
    return scripts?.['check:rapide'] === 'npm run check:statique && vitest run --changed HEAD';
  } catch {
    return false;
  }
}

/** Point d'entrée (injectable pour les tests) : renvoie le code de sortie. */
export function principal({
  racine = process.cwd(),
  args = [],
  lancer = lancerNpm,
  lancerTests = lancerTestsDepuis,
  lancerE2e = lancerParcours,
  journal = console.log,
} = {}) {
  const inconnues = args.filter((a) => !OPTIONS.includes(a));
  if (inconnues.length) {
    console.error(`[check:tache] Option inconnue : ${inconnues.join(' ')}. Options : --complet, --couverture.`);
    return 2;
  }
  const force = args.includes('--complet');
  const etatGit = force ? {} : etatDepuisControleComplet(racine);
  const { complet, raisons } = decider({ ...etatGit, force, existe: (f) => existsSync(join(racine, f)) });
  const parcours = complet ? [] : parcoursTouches(etatGit.fichiers ?? []);
  journal(`[check:tache] Vérification ${complet ? 'COMPLÈTE (check:all)' : 'rapide (check:rapide)'}.`);
  for (const r of raisons) journal(`  - ${r}`);
  if (!complet)
    journal(
      '  Tâche ordinaire : tests liés aux fichiers modifiés. Ajoutez « npm run e2e » si un écran a changé sans que son parcours de test change.',
    );
  if (parcours.length) journal(`  Puis les parcours modifiés : ${parcours.join(', ')}.`);
  const etat = complet ? releverEtat(racine) : null;
  // --couverture (v24.1, fin de lot) : les tests unitaires du contrôle complet mesurent aussi la couverture du domaine,
  // au lieu d'être relancés une seconde fois par « npm run couverture » (≈ 7 min de moins par check:lot sur GitHub).
  const couverture = complet && args.includes('--couverture');
  if (couverture) journal('  Couverture du domaine mesurée pendant les tests unitaires (seuil 90 %).');
  else if (args.includes('--couverture')) journal('  --couverture ignoré : vérification rapide.');
  // Mesure fraîche obligatoire : sans elle, le seuil ne serait pas appliqué et le rapport qualité relirait l'ancienne.
  if (couverture) rmSync(join(racine, 'coverage'), { recursive: true, force: true });
  // Des commits depuis le dernier contrôle complet : leurs tests sont lancés plus bas, fichiers non commités compris ;
  // check:statique (check:rapide sans les tests) évite de lancer deux fois ceux des fichiers non commités.
  const note = complet ? null : lireNote(racine);
  const testsDepuisNote = !complet && etatGit.commitsDepuisComplet > 0 && Boolean(note?.commit);
  // check:rapide adapté par l'application : lancé tel quel, son étape ajoutée ne doit pas disparaître.
  const script = complet ? 'check:all' : testsDepuisNote && rapideStandard(racine) ? 'check:statique' : 'check:rapide';
  let code = couverture ? lancer(racine, script, { KIT_COUVERTURE: '1' }) : lancer(racine, script);
  if (couverture && code === 0 && !existsSync(join(racine, RESUME_COUVERTURE))) {
    console.error(
      `[check:tache] Couverture non mesurée (${RESUME_COUVERTURE} absent) : vite.config.ts doit activer la couverture quand KIT_COUVERTURE vaut 1 (« enabled: process.env.KIT_COUVERTURE === '1' »). Le seuil de 90 % n'a pas été vérifié.`,
    );
    code = 1;
  }
  if (complet && code === 0) {
    noterControleComplet(racine, etat);
    noterEtapes(racine); // preuve lue par le rapport qualité
  }
  if (testsDepuisNote && code === 0) {
    journal(`  Tests des fichiers modifiés depuis le dernier contrôle complet (${etatGit.commitsDepuisComplet} commit(s)).`);
    code = lancerTests(racine, note.commit);
  }
  if (code === 0 && parcours.length) code = lancerE2e(racine, parcours);
  // Un rouge annule toute preuve antérieure : check:lot ne peut pas reprendre un ancien vert.
  if (code !== 0) rmSync(join(racine, NOTE_LOT), { force: true });
  return code;
}

if (estPrincipal(import.meta.url)) {
  if (!existsSync('package.json')) {
    console.error('[check:tache] À lancer depuis la racine du projet.');
    process.exit(1);
  }
  process.exit(principal({ args: process.argv.slice(2) }));
}
