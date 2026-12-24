// Démarrage du kit, identique sous Windows, Linux et Mac (double-clic sur demarrer.cmd, session Claude, terminal) :
//   npm run demarrer   (ou node tools/demarrer.mjs)
// Installe ce qui manque (dépôt git, dépendances, navigateur de test), contrôle (npm run check) et fait le premier
// commit. Relançable sans risque : chaque étape déjà faite est sautée. Un agent le lance seul au premier message.
// Vérifie d'abord les 4 prérequis (Node 20+, Git, VS Code 1.106+, extension Copilot) ; lancé à la main (double-clic),
// propose d'installer ce qui manque (winget sous Windows, extension par VS Code), sinon explique comment faire.
// Demande le nom et l'e-mail Git s'ils manquent (à la main) ; après un échec de téléchargement, explique le proxy d'entreprise.
// v24.6 : lancé par un agent (session GitHub Copilot ou Claude, sans terminal interactif), ne pose aucune question et ne
// contrôle que Node et Git ; installe toujours le kit à la racine du dépôt git (remonte un kit dézippé dans un
// sous-dossier, ne crée jamais de dépôt imbriqué) ; range le zip dans .kit/ ; fait le premier commit ;
// « --envoyer » l'envoie sur GitHub (prompt de démarrage : l'utilisateur l'a demandé en le collant).
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { rangerZip } from './manifeste-kit.mjs';
import { pathToFileURL } from 'node:url';

const WINDOWS = process.platform === 'win32';

/** Étapes à faire selon l'état du dossier (fonction pure, testée). */
export function etapes(etat) {
  const liste = [];
  if (!etat.depot) liste.push({ id: 'git', libelle: 'Dépôt git', commande: ['git', ['init', '-b', 'main']] });
  if (!etat.dependances) {
    liste.push({ id: 'npm', libelle: 'Dépendances (npm install)', commande: ['npm', ['install']] });
    liste.push({ id: 'navigateur', libelle: 'Navigateur de test (Chromium)', commande: ['npx', ['playwright', 'install', 'chromium']] });
  }
  liste.push({ id: 'controle', libelle: 'Contrôle (npm run check)', commande: ['npm', ['run', 'check']] });
  // Premier commit : dépôt sans commit, ou dépôt créé sur GitHub avec un README (le kit n'y est pas encore committé).
  if (!etat.commits || etat.kitCommitte === false)
    liste.push({
      id: 'commit',
      libelle: 'Premier commit',
      commande: ['git', ['commit', '-qm', `Kit socle${etat.version ? ` ${etat.version}` : ''}`]],
      avant: ['git', ['add', '-A']],
    });
  if (etat.envoyer)
    liste.push({ id: 'envoi', libelle: 'Envoi sur GitHub (git push)', commande: ['git', ['push', '-u', 'origin', 'HEAD']] });
  return liste;
}

/**
 * Fichiers mis en veille sur le dépôt public du kit (sinon Dependabot y ouvrirait des pull requests), remis en place
 * dans une application créée avec « Use this template ». Renvoie les fichiers restaurés.
 */
export const MODELES = ['.github/dependabot.yml'];
export function restaurerModeles(racine = '.') {
  const restaures = [];
  for (const f of MODELES) {
    const modele = join(racine, `${f}.modele`);
    if (existsSync(modele) && !existsSync(join(racine, f))) {
      renameSync(modele, join(racine, f));
      restaures.push(f);
    }
  }
  return restaures;
}

/** Compare deux versions « 1.106.2 » : vraie si v ≥ min. */
export function versionAuMoins(v, min) {
  const a =
    String(v ?? '')
      .match(/\d+/g)
      ?.map(Number) ?? [];
  const b = min.split('.').map(Number);
  for (let i = 0; i < b.length; i++) {
    if ((a.at(i) ?? 0) !== b.at(i)) return (a.at(i) ?? 0) > b.at(i);
  }
  return true;
}

/**
 * Les 4 prérequis d'après ce que le poste a répondu (fonction pure, testée).
 * Node et Git sont bloquants ; VS Code et Copilot ne servent qu'au parcours VS Code (Claude Code et claude.ai s'en passent).
 * sonde = { node: '22.1.0', git: 'git version 2.45.1' | null, code: '1.106.2' | null, extensions: ['github.copilot-chat'] | null }
 */
export function verifierPrerequis(sonde) {
  const vscode = 'parcours VS Code + Copilot seulement ; Claude Code et claude.ai s’en passent';
  // Copilot Chat est intégré aux versions récentes de VS Code : l'absence d'extension n'est plus une preuve d'absence.
  const copilot = (sonde.extensions ?? []).some((e) => /^github\.copilot(-chat)?$/i.test(e)) || versionAuMoins(sonde.code, '1.106');
  return [
    {
      id: 'node',
      nom: 'Node.js 20 ou plus',
      ok: versionAuMoins(sonde.node, '20'),
      bloquant: true,
      message: `version ${sonde.node} trop ancienne : installez la version LTS`,
      lien: 'https://nodejs.org',
      installer: null,
    },
    {
      id: 'git',
      nom: 'Git',
      ok: Boolean(sonde.git),
      bloquant: true,
      message: 'absent',
      lien: 'https://git-scm.com',
      installer: ['winget', ['install', '--id', 'Git.Git', '-e', '--accept-source-agreements', '--accept-package-agreements']],
      relancer: true,
    },
    {
      id: 'vscode',
      nom: 'VS Code 1.106 ou plus',
      ok: versionAuMoins(sonde.code, '1.106'),
      bloquant: false,
      message: sonde.code
        ? `version ${sonde.code} trop ancienne pour les boutons de passage : menu Aide › Rechercher les mises à jour (${vscode})`
        : `absent (${vscode})`,
      lien: 'https://code.visualstudio.com',
      installer: sonde.code
        ? null
        : ['winget', ['install', '--id', 'Microsoft.VisualStudioCode', '-e', '--accept-source-agreements', '--accept-package-agreements']],
    },
    {
      id: 'copilot',
      nom: 'Extension GitHub Copilot de VS Code',
      ok: !sonde.code || copilot,
      bloquant: false,
      message:
        'absente : elle s’installe dans VS Code, puis connectez-vous par l’icône Copilot en bas de la fenêtre (la discussion Copilot du site GitHub ne suffit pas)',
      lien: 'https://code.visualstudio.com/docs/copilot/setup',
      installer: ['code', ['--install-extension', 'GitHub.copilot-chat']],
    },
  ];
}

function sonderPoste(agent = false) {
  const sortie = (cmd, args) => {
    const r = lancer([cmd, args], { silencieux: true });
    return r.status === 0 ? String(r.stdout ?? '').trim() : null;
  };
  const code = agent ? null : (sortie('code', ['--version'])?.split(/\r?\n/).at(0) ?? null);
  return {
    node: process.versions.node,
    git: sortie('git', ['--version']),
    code,
    extensions: code ? (sortie('code', ['--list-extensions'])?.split(/\r?\n/) ?? []) : null,
  };
}

/** Affiche les prérequis manquants et, à la main sous Windows (ou pour l'extension), propose de les installer. */
async function prerequis(agent) {
  // Lancé par un agent : il est lui-même l'outil de développement ; seuls Node et Git comptent.
  const manquants = verifierPrerequis(sonderPoste(agent)).filter((p) => !p.ok && (!agent || p.bloquant));
  if (!manquants.length) {
    console.log(
      agent ? '[demarrer] Prérequis : Node.js et Git présents.' : '[demarrer] Prérequis : Node.js, Git, VS Code et Copilot présents.',
    );
    return 0;
  }
  const interactif = !agent && process.stdin.isTTY && process.stdout.isTTY;
  const winget = WINDOWS && lancer(['winget', ['--version']], { silencieux: true }).status === 0;
  const question = interactif ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  let bloque = false;
  try {
    for (const p of manquants) {
      console.log(`[demarrer] ${p.nom} : ${p.message}.`);
      const possible = p.installer && (p.installer[0] !== 'winget' || winget);
      if (question && possible) {
        const reponse = (await question.question(`  L'installer maintenant ? (O/N) `)).trim().toLowerCase();
        if (reponse.startsWith('o') && lancer(p.installer).status === 0) {
          console.log(
            p.relancer || p.installer[0] === 'winget'
              ? '  Installé. Fermez cette fenêtre puis relancez demarrer.cmd (le poste doit relire ses outils).'
              : '  Installé.',
          );
          if (p.relancer) bloque = true;
          continue;
        }
      }
      console.log(`  Pour l'installer : ${p.lien}`);
      if (p.bloquant) bloque = true;
    }
  } finally {
    question?.close();
  }
  return bloque ? 1 : 0;
}

/** Nom et e-mail Git plausibles (fonction pure, testée). */
export function identiteValide(nom, email) {
  return String(nom ?? '').trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? '').trim());
}

/** Message quand Git ne connaît pas l'identité et que personne ne peut répondre (agent) : l'agent le relaie. */
export const MESSAGE_IDENTITE = [
  "[demarrer] Git ne connaît pas votre identité (nom et e-mail, inscrits dans l'historique des versions).",
  '  Lancez ces deux commandes avec vos informations, puis relancez :',
  '  git config --global user.name "Prénom Nom"',
  '  git config --global user.email "vous@entreprise.fr"',
].join('\n');

/** Message pour l'agent quand Git ne connaît pas l'identité : la demander dans le chat, la régler pour ce dépôt. */
export const MESSAGE_IDENTITE_AGENT = [
  "[demarrer] Git ne connaît pas l'identité de l'utilisateur (nom et e-mail, inscrits dans l'historique des versions).",
  "  Agent : demande-les à l'utilisateur dans le chat (jamais dans le terminal), puis lance, dans ce dossier :",
  '  git config user.name "Prénom Nom"',
  '  git config user.email "adresse@entreprise.fr"',
  '  et relance la même commande d’installation (les étapes déjà faites sont sautées).',
].join('\n');

/** Demande le nom et l'e-mail Git s'ils manquent ; faux si l'identité reste inconnue. */
async function identiteGit(agent, racine) {
  const lire = (cle) => String(lancer(['git', ['config', cle]], { silencieux: true, cwd: racine }).stdout ?? '').trim();
  if (lire('user.name') && lire('user.email')) return true;
  if (agent || !(process.stdin.isTTY && process.stdout.isTTY)) {
    console.error(agent ? MESSAGE_IDENTITE_AGENT : MESSAGE_IDENTITE);
    return false;
  }
  console.log(
    "[demarrer] Git a besoin de votre nom et de votre e-mail (inscrits dans l'historique des versions, une seule fois par poste).",
  );
  const question = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (let essai = 0; essai < 3; essai++) {
      const nom = (await question.question('  Prénom et nom : ')).trim();
      const email = (await question.question('  E-mail : ')).trim();
      if (!identiteValide(nom, email)) {
        console.log('  Nom ou e-mail incomplet, recommencez.');
        continue;
      }
      lancer(['git', ['config', '--global', 'user.name', nom]], { silencieux: true });
      lancer(['git', ['config', '--global', 'user.email', email]], { silencieux: true });
      return Boolean(lire('user.name') && lire('user.email'));
    }
  } finally {
    question.close();
  }
  console.error(MESSAGE_IDENTITE);
  return false;
}

/**
 * Aide après l'échec d'un téléchargement (fonction pure, testée) : sur un réseau d'entreprise, le proxy ou son certificat.
 * id = 'npm' | 'navigateur' ; env = variables d'environnement ; proxyNpm = réglage `npm config get https-proxy`.
 */
export function aideTelechargement(id, { env = {}, proxyNpm = null, windows = false } = {}) {
  if (id !== 'npm' && id !== 'navigateur') return [];
  const proxyEnv = env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy || '';
  const proxy = proxyNpm && proxyNpm !== 'null' && proxyNpm !== 'undefined' ? proxyNpm : proxyEnv;
  const lignes = [
    "[demarrer] Aide : sur un réseau d'entreprise, la cause la plus fréquente est le proxy ou son certificat.",
    "  Adresse du proxy et certificat : demandez-les au support informatique (ou passez par un autre réseau, par exemple le partage de connexion d'un téléphone).",
  ];
  if (id === 'npm') {
    lignes.push(
      proxy
        ? `  Proxy déjà réglé (${proxy}) : vérifiez l'adresse avec le support.`
        : '  Régler le proxy pour npm :\n    npm config set proxy http://ADRESSE:PORT\n    npm config set https-proxy http://ADRESSE:PORT',
      '  Message « SELF_SIGNED_CERT_IN_CHAIN » ou « UNABLE_TO_GET_ISSUER_CERT » : certificat du proxy à déclarer :',
      '    npm config set cafile "CHEMIN/certificat-entreprise.pem"',
      '  Ne désactivez jamais la vérification des certificats (strict-ssl false).',
    );
  } else {
    const definir = windows ? 'set HTTPS_PROXY=http://ADRESSE:PORT' : 'export HTTPS_PROXY=http://ADRESSE:PORT';
    lignes.push(
      proxyEnv
        ? `  Proxy déjà réglé (${proxyEnv}) : vérifiez l'adresse avec le support.`
        : `  Le navigateur de test lit le proxy dans la variable HTTPS_PROXY : ${definir} puis relancez dans la même fenêtre.`,
      '  Sans navigateur de test, tout fonctionne sauf les tests dans le navigateur (fin de lot).',
    );
  }
  lignes.push('  Puis relancez « npm run demarrer » (ou demarrer.cmd) : les étapes déjà faites sont sautées.');
  return lignes;
}

function afficherAide(id) {
  const proxyNpm =
    id === 'npm' ? String(lancer(['npm', ['config', 'get', 'https-proxy']], { silencieux: true }).stdout ?? '').trim() : null;
  for (const l of aideTelechargement(id, { env: process.env, proxyNpm, windows: WINDOWS })) console.log(l);
}

export const FICHIER_NAVIGATEUR = 'node_modules/.cache/kit-socle/navigateur.txt';

/** Navigateurs Chromium déjà présents sur le poste (images cloud, installations précédentes), du plus adapté au moins adapté. */
export function candidatsNavigateur(env = process.env, lister = listerOptPw) {
  const liste = [];
  if (env.PW_EXECUTABLE_PATH) liste.push(env.PW_EXECUTABLE_PATH);
  for (const d of lister()) {
    if (d.startsWith('chromium_headless_shell-')) liste.push(`/opt/pw-browsers/${d}/chrome-headless-shell-linux64/chrome-headless-shell`);
    else if (d.startsWith('chromium-')) liste.push(`/opt/pw-browsers/${d}/chrome-linux/chrome`);
  }
  return liste;
}
function listerOptPw() {
  try {
    return readdirSync('/opt/pw-browsers').sort().reverse();
  } catch {
    return [];
  }
}

/** Message final selon l'outil utilisé. */
export function suite() {
  return [
    'PRÊT. Étape suivante :',
    '  - VS Code + Copilot : chat (Ctrl+Alt+I), agent « Cadreur » dans la liste, écrivez « Bonjour ».',
    '  - Claude Code ou claude.ai : écrivez « Bonjour » (le cadrage démarre seul).',
    'Après le cadrage : bouton « Lancer la construction » (VS Code) ou réponse « oui » (Claude).',
  ].join('\n');
}

/**
 * Commande à lancer, sans shell (fonction pure, testée) : sous Windows, npm et npx passent par leur script JavaScript
 * lancé par node (pas de .cmd, pas de « shell: true », donc ni avertissement DEP0190 ni souci de chemin avec espaces) ;
 * code passe par cmd.exe avec des arguments fixes.
 */
export function commandeSansShell(cmd, args, { windows = WINDOWS, node = process.execPath, existe = existsSync } = {}) {
  if (!windows) return [cmd, args];
  if (cmd === 'npm' || cmd === 'npx') {
    const script = join(dirname(node), 'node_modules', 'npm', 'bin', `${cmd}-cli.js`);
    if (existe(script)) return [node, [script, ...args]];
    // Node installé autrement (nvm, volta…) : npm lancé par npm donne son propre chemin.
    const parNpm = process.env.npm_execpath && cmd === 'npm' ? process.env.npm_execpath : null;
    if (parNpm && existe(parNpm)) return [node, [parNpm, ...args]];
    return ['cmd.exe', ['/d', '/s', '/c', [cmd, ...args].join(' ')]];
  }
  if (cmd === 'code') return ['cmd.exe', ['/d', '/s', '/c', ['code', ...args].join(' ')]];
  return [cmd, args];
}

function lancer([cmd, args], options = {}) {
  const [exe, arguments_] = commandeSansShell(cmd, args);
  return spawnSync(exe, arguments_, {
    stdio: options.silencieux ? 'pipe' : 'inherit',
    shell: false,
    encoding: 'utf8',
    cwd: options.cwd ?? process.cwd(),
  });
}

function etatDuDossier(racine) {
  const depot = existsSync(join(racine, '.git'));
  const commits = depot && lancer(['git', ['rev-parse', '--verify', 'HEAD']], { silencieux: true, cwd: racine }).status === 0;
  const kitCommitte = commits
    ? lancer(['git', ['cat-file', '-e', 'HEAD:garde-fous.lock.json']], { silencieux: true, cwd: racine }).status === 0
    : false;
  return { depot, commits, kitCommitte, dependances: existsSync(join(racine, 'node_modules')) };
}

/** Racine du dépôt git qui contient ce dossier (même s'il est plus haut), ou null. */
export function racineGit(dossier) {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: dossier, encoding: 'utf8' });
  return r.status === 0 ? resolve(r.stdout.trim()) : null;
}

/** Fichiers que GitHub crée avec un dépôt neuf : le kit les remplace sans demander. */
export const FICHIERS_DE_CREATION = ['README.md', '.gitignore', 'LICENSE', '.gitattributes'];

/**
 * Place du kit (fonction testée) : il doit être à la racine du dépôt git. Rend { racine } (rien à faire),
 * { remonter: { depuis, vers, conflits: [] } } ou { refus }. Ne crée jamais de dépôt imbriqué.
 */
const reel = (chemin) => {
  try {
    return realpathSync.native(chemin); // nom long, comme git (Windows : RUNNER~1 → runneradmin)
  } catch {
    return resolve(chemin);
  }
};

/** Fichier suivi par git et sans modification locale (créé par GitHub avec le dépôt, par exemple). */
function propre(racine, fichier) {
  const suivi = spawnSync('git', ['ls-files', '--error-unmatch', '--', fichier], { cwd: racine }).status === 0;
  return suivi && spawnSync('git', ['diff', '--quiet', 'HEAD', '--', fichier], { cwd: racine }).status === 0;
}

export function placeDuKit(dossier, { git = racineGit(dossier), lister = readdirSync, estPropre = propre } = {}) {
  const ici = reel(dossier);
  if (git) git = reel(git);
  if (!git || git === ici) return { racine: ici };
  const rel = relative(git, ici);
  if (rel.startsWith('..')) return { racine: ici };
  if (existsSync(join(git, 'garde-fous.lock.json')))
    return {
      refus: `Le dépôt ${git} contient déjà un kit : « ${rel} » serait un second kit imbriqué. Supprimez ce sous-dossier, ou installez dans un autre dépôt.`,
    };
  if (rel.split(/[\\/]/).length > 1)
    return {
      refus: `Le kit est dans « ${rel} », à plus d'un niveau sous la racine du dépôt ${git} : déplacez son contenu à la racine, puis relancez.`,
    };
  // Comparaison sans la casse : Windows et macOS ne distinguent pas « Docs » de « docs ».
  const enHaut = new Map(
    lister(git)
      .filter((n) => n !== '.git' && n !== rel)
      .map((n) => [n.toLowerCase(), n]),
  );
  const conflits = lister(ici).filter((n) => {
    const enFace = enHaut.get(n.toLowerCase());
    if (!enFace) return false;
    // Fichiers créés par GitHub avec le dépôt : remplacés seulement s'ils n'ont pas été modifiés.
    return !(FICHIERS_DE_CREATION.includes(enFace) && estPropre(git, enFace));
  });
  if (conflits.length)
    return {
      refus: `Impossible de remonter le kit à la racine du dépôt ${git} sans écraser : ${conflits.join(', ')}. Déplacez ou supprimez ces fichiers, puis relancez.`,
    };
  return { remonter: { depuis: ici, vers: git } };
}

function remonter({ depuis, vers }) {
  // Le verrou en dernier : une remontée interrompue (fichier tenu ouvert sous Windows) se reprend en relançant.
  const noms = readdirSync(depuis).sort((a, b) => (a === 'garde-fous.lock.json') - (b === 'garde-fous.lock.json'));
  for (const nom of noms) renameSync(join(depuis, nom), join(vers, nom));
  rmdirSync(depuis);
}

/** Zip du kit à la racine (déposé là pour l'installation) : rangé dans .kit/ (référence des mises à jour). */
function rangerLeZip(racine) {
  const zips = readdirSync(racine).filter((n) => /^kit-socle-application-v\d+(?:\.\d+)*\.zip$/i.test(n));
  for (const z of zips)
    console.log(`[demarrer] Zip du kit rangé dans ${rangerZip(racine, z)} (versionné : sert de référence aux mises à jour).`);
}

export async function demarrer(dossier = '.', { agent = !process.stdin.isTTY, envoyer = false } = {}) {
  if ((await prerequis(agent)) !== 0) {
    console.error('[demarrer] Prérequis manquants : installez-les, puis relancez.');
    return 1;
  }
  const place = placeDuKit(dossier);
  if (place.refus) {
    console.error(`[demarrer] ${place.refus}`);
    return 1;
  }
  if (place.remonter) {
    remonter(place.remonter);
    console.log(`[demarrer] Kit remonté à la racine du dépôt : ${place.remonter.vers} (pas de dépôt imbriqué).`);
  }
  const racine = place.racine ?? place.remonter.vers;
  process.chdir(racine);
  for (const f of restaurerModeles(racine)) console.log(`[demarrer] ${f} remis en place (à inclure dans votre prochain commit).`);
  rangerLeZip(racine);
  const etat = etatDuDossier(racine);
  let version = null;
  try {
    version = JSON.parse(readFileSync(join(racine, 'kit.json'), 'utf8')).version ?? null;
  } catch {
    // kit.json absent : commit sans numéro de version.
  }
  if (!etat.kitCommitte && !(await identiteGit(agent, racine))) return 1;
  const sansOrigine = envoyer && lancer(['git', ['remote', 'get-url', 'origin']], { silencieux: true, cwd: racine }).status !== 0;
  for (const e of etapes({ ...etat, version, envoyer: envoyer && !sansOrigine })) {
    console.log(`[demarrer] ${e.libelle}…`);
    if (e.avant) lancer(e.avant, { silencieux: true });
    if (lancer(e.commande).status !== 0) {
      if (e.id === 'navigateur') {
        // Téléchargement bloqué (proxy d'entreprise, espace cloud) : utiliser un Chromium déjà présent.
        const trouve = candidatsNavigateur().find((c) => existsSync(c));
        if (trouve) {
          mkdirSync(join(racine, 'node_modules', '.cache', 'kit-socle'), { recursive: true });
          writeFileSync(join(racine, FICHIER_NAVIGATEUR), `${trouve}\n`);
          console.log(`[demarrer] Téléchargement impossible : navigateur du poste utilisé pour les tests (${trouve}).`);
          continue;
        }
        console.warn(
          '[demarrer] Navigateur de test indisponible : les tests dans le navigateur ne pourront pas tourner (définir PW_EXECUTABLE_PATH).',
        );
        afficherAide('navigateur');
        continue;
      }
      console.error(`[demarrer] Échec : ${e.libelle}. Lisez le message ci-dessus, corrigez, puis relancez « npm run demarrer ».`);
      if (e.id === 'npm') afficherAide('npm');
      return 1;
    }
  }
  if (sansOrigine)
    console.log(
      '[demarrer] Pas encore de dépôt GitHub relié (remote « origin ») : créez le dépôt sur GitHub (vide), puis « git remote add origin <adresse> » et « git push -u origin HEAD ».',
    );
  console.log(`\n${suite()}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  process.exit(await demarrer('.', { agent: args.includes('--agent') || !process.stdin.isTTY, envoyer: args.includes('--envoyer') }));
}
