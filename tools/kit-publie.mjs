// Mise à jour du kit identique à la version publiée (v24.10) : validée par comparaison, sans phrase ni clic.
//   npm run kit:recuperer       dépose la dernière version publiée dans .kit/arrivee/ (rien n'est appliqué)
//   npm run garde-fous:kit      (mode d'accord « simple » seulement, voir tools/accord.mjs)
//
// La référence est le zip de la Release GitHub du dépôt du kit, téléchargé à chaque fois : jamais le zip posé dans le
// projet, que l'agent peut écrire. Chaque garde-fou changé doit être, au caractère près, ce que donne la mise à jour : la
// version publiée, la version déjà validée de l'application, ou leur fusion automatique (détail : horsKit). Un seul écart : rien n'est validé, et
// l'utilisateur décide (phrase ou GitHub). Le même contrôle permet de fusionner la demande de mise à jour.
// Limite assumée : qui peut publier sur le dépôt du kit peut changer les contrôles des applications en mode simple.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lireAccord } from './accord.mjs';
import { codeValide } from './code-valide.mjs';
import { nomDepot } from './garde-fous-github.mjs';
import { FICHIER_VERROU, PROTEGES, calculerEmpreintes, commiterValidation, erreursHorsDemandes, valider, verifier } from './garde-fous.mjs';
import { estPrincipal } from './principal.mjs';
import { contenu } from './resume-garde-fous.mjs';

const refuser = (raison) => {
  throw new Error(raison);
};
const MANIFESTE = '.kit/manifeste.json';
const ZIP_KIT = /^\.kit\/kit-socle-application-v\d+(\.\d+)*\.zip$/;
const VERSION = /^v\d+(\.\d+)*$/;
const lireJson = (chemin) => JSON.parse(readFileSync(chemin, 'utf8'));
const git = (racine, ...args) => {
  const r = spawnSync('git', args, { cwd: racine, encoding: 'utf8' });
  if (r.status !== 0) refuser(`git ${args[0]} a échoué : ${String(r.stderr).trim().split('\n')[0]}`);
  return r.stdout.trim();
};

/** gh api en binaire (zip) ou en JSON. */
function ghApi(chemin, { binaire = false } = {}) {
  const r = spawnSync('gh', ['api', '--hostname', 'github.com', chemin, ...(binaire ? ['-H', 'Accept: application/octet-stream'] : [])], {
    maxBuffer: 256 * 1024 * 1024,
  });
  if (r.error) refuser('GitHub CLI (gh) absent ou non connecté.');
  if (r.status !== 0) refuser(`GitHub a refusé (${chemin}).`);
  return binaire ? r.stdout : JSON.parse(r.stdout.toString('utf8'));
}

/** Zip officiel d'une version : { zip (chemin), depot, retirer() }. */
export function telechargerPublie(version, depot, { api = ghApi } = {}) {
  if (!VERSION.test(version ?? '')) refuser('version du kit illisible.');
  const release = api(`repos/${depot}/releases/tags/${version}`);
  if (release.draft || release.prerelease || release.tag_name !== version) refuser(`${version} n’est pas publiée sur ${depot}.`);
  const nom = `kit-socle-application-${version}.zip`;
  const fichier = (release.assets ?? []).find((a) => a.name === nom) ?? refuser(`${nom} absent de la version publiée sur ${depot}.`);
  const octets = api(`repos/${depot}/releases/assets/${fichier.id}`, { binaire: true });
  const somme = `sha256:${createHash('sha256').update(octets).digest('hex')}`;
  if (fichier.digest && fichier.digest !== somme) refuser(`${nom} : empreinte différente de celle donnée par GitHub.`);
  const dossier = mkdtempSync(join(tmpdir(), 'kit-publie-'));
  writeFileSync(join(dossier, nom), octets);
  return { zip: join(dossier, nom), depot, retirer: () => rmSync(dossier, { recursive: true, force: true }) };
}

/** Garde-fous changés entre deux états du projet, et ceux que la référence d'« apres » ne connaît pas encore. */
export function gardeFousChanges(avant, apres) {
  const a = calculerEmpreintes(avant);
  const b = calculerEmpreintes(apres);
  const changes = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((f) => a[f] !== b[f]);
  return [...new Set([...changes, ...ecartsConnus(avant, apres).map((e) => e.fichier)])].sort();
}

/**
 * Écarts avec la référence d'« apres », sans les garde-fous que cette version de l'outil ne connaît pas encore : une
 * version du kit qui en protège de nouveaux les inscrit dans le verrou, et cet outil les croirait supprimés. Le second
 * passage, fait par l'outil de la nouvelle version, les compare (raisonDuRefus).
 */
function ecartsConnus(avant, apres) {
  const reference = lireJson(join(avant, FICHIER_VERROU)).empreintes ?? {};
  const protege = (f) => PROTEGES.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p));
  return verifier(apres, { strict: true }).ecarts.filter((e) => e.nature !== 'supprimé' || e.fichier in reference || protege(e.fichier));
}

/**
 * Garde-fous dont le contenu n'est pas celui attendu d'une mise à jour. Pour chacun : L = version validée de
 * l'application, B = kit installé, N = kit publié. `prevu(element)` : { contenu, conflit } calculé par l'outil de mise à
 * jour, ou null s'il n'écrit pas ce fichier. Accepté :
 *  - N, si l'application n'avait pas personnalisé ce garde-fou, ou si l'outil le signale en conflit (choix A/B/C montré) ;
 *  - L, s'il était validé (version gardée) ;
 *  - la fusion automatique exacte ;
 *  - la disparition, seulement si le kit retire un fichier que l'application n'avait pas touché.
 * Tous les garde-fous du kit publié sont vus, même inchangés : une mise à jour faite à moitié est un écart.
 */
export function horsKit({ avant, apres, publie, installe, prevu = () => null }) {
  const valides = lireJson(join(avant, FICHIER_VERROU)).empreintes ?? {};
  const actuels = calculerEmpreintes(avant);
  const changes = new Set(gardeFousChanges(avant, apres));
  const vus = new Set([...changes, ...Object.keys(calculerEmpreintes(publie))]);
  return [...vus].sort().filter((f) => {
    const [L, B, N, obtenu] = [avant, installe, publie, apres].map((dossier) => contenu(dossier, f));
    const valide = f in valides && valides[f] === actuels[f];
    const plan = prevu(f);
    if (L === B && plan?.contenu !== undefined && !plan.conflit && obtenu !== plan.contenu) return true;
    if (obtenu === undefined) return !(L === undefined || (L === B && N === undefined));
    if (obtenu === L && !changes.has(f)) return false;
    if (obtenu === N && (L === B || L === undefined || L === N || plan?.conflit)) return false;
    // Nouvellement protégé par cette version du kit, et inchangé : le contenu de l'application reste le sien.
    if (obtenu === L && (valide || !(f in valides))) return false;
    return !(valide && plan?.contenu !== undefined && obtenu === plan.contenu);
  });
}

/** Garde-fous qui sont des liens : leur contenu pourrait changer sans qu'ils changent. */
function liens(racine) {
  return [FICHIER_VERROU, MANIFESTE, ...Object.keys(calculerEmpreintes(racine))].filter((f) => {
    let courant = racine;
    return f
      .split('#')[0]
      .split('/')
      .some((m) => {
        courant = join(courant, m);
        return existsSync(courant) && lstatSync(courant).isSymbolicLink();
      });
  });
}

const memeZip = (outil, a, b) => {
  const [x, y] = [a, b].map((z) => outil.lireZip(readFileSync(z)));
  return x.size === y.size && [...x].every(([nom, octets]) => y.get(nom)?.equals(octets));
};

/**
 * Compare le passage de « avant » (dernier état validé) à « apres » avec la version publiée ; lève une erreur au premier
 * écart. `avant` et `apres` : dossiers de travail git ; `autres` : fichiers sensibles sans empreinte, à comparer aussi. Rend
 * { version, de, depot, changes, remplaces } ; `remplaces` : garde-fous personnalisés par l'application, repris du kit.
 */
export async function comparerAuPublie({ avant, apres, depot, autres = [], telecharger = telechargerPublie }) {
  const m0 = lireJson(join(avant, MANIFESTE));
  const m1 = lireJson(join(apres, MANIFESTE));
  const reste = (m) => JSON.stringify(Object.entries(m).filter(([cle]) => !['version', 'zip', 'misesAJour', 'modules'].includes(cle)));
  if (reste(m0) !== reste(m1)) refuser(`${MANIFESTE} : autre chose que la version a changé.`);
  const [modules0, modules] = [m0.modules ?? [], m1.modules ?? []];
  if (modules0.some((m) => !modules.includes(m)) || modules.some((m) => !/^[a-z0-9-]+$/.test(m)))
    refuser(`${MANIFESTE} : liste des modules optionnels inattendue.`);
  const lien = liens(apres)[0];
  if (lien) refuser(`${lien} est un lien symbolique.`);
  // L'outil qui prépare le kit et calcule la fusion est celui de la dernière validation, jamais une version en attente.
  const valide = codeValide(avant, ['tools/mettre-a-jour-kit.mjs']);
  if (valide.erreur) refuser(valide.erreur);
  const aRetirer = [valide.retirer];
  try {
    if (valide.manquants.length) refuser('outil de mise à jour absent de la dernière validation.');
    const outil = await import(pathToFileURL(join(valide.dossier, 'tools', 'mettre-a-jour-kit.mjs')).href);
    if (outil.comparerVersions(m1.version, m0.version) <= 0)
      refuser(`ce n’est pas une mise à jour du kit (${m0.version} → ${m1.version}).`);
    const officiel = telecharger(m1.version, depot);
    aRetirer.push(officiel.retirer);
    const zipLocal = m1.zip ?? '';
    if (!ZIP_KIT.test(zipLocal) || !existsSync(join(apres, zipLocal)) || !memeZip(outil, officiel.zip, join(apres, zipLocal)))
      refuser(`${zipLocal || 'zip du kit'} : contenu différent de la version ${m1.version} publiée sur ${depot}.`);
    const prettier = [apres, avant, process.cwd(), resolve(fileURLToPath(import.meta.url), '..', '..')]
      .map((d) => join(d, 'node_modules', 'prettier', 'bin', 'prettier.cjs'))
      .find((p) => existsSync(p));
    const preparer = async (zip) => {
      const { dossier } = await outil.preparer(zip, { variante: m1.variante, modules }, { prettier: prettier ?? null });
      aRetirer.push(() => rmSync(dossier, { recursive: true, force: true }));
      return dossier;
    };
    const publie = await preparer(officiel.zip);
    const inconnu = modules.find((m) => !modules0.includes(m) && !existsSync(join(publie, 'modules-optionnels', m)));
    if (inconnu) refuser(`module optionnel « ${inconnu} » absent du kit publié.`);
    // Kit installé : zip committé à la dernière validation, sinon la version publiée de ce numéro.
    let zipInstalle = join(avant, m0.zip ?? '?');
    if (!existsSync(zipInstalle)) {
      const ancien = telecharger(m0.version, depot);
      aRetirer.push(ancien.retirer);
      zipInstalle = ancien.zip;
    }
    const installe = await preparer(zipInstalle);
    const { actions } = outil.classer({
      base: outil.listerArbre(installe),
      nouveau: outil.listerArbre(publie),
      lireLocal: (c) => (existsSync(join(avant, c)) ? readFileSync(join(avant, c)) : undefined),
    });
    const plans = new Map(actions.map((a) => [a.chemin, a]));
    const prevu = (element) => {
      const [fichier, champ] = element.split('#');
      const action = plans.get(fichier);
      if (!action) return null;
      const conflit = action.type === 'conflit';
      if (action.action !== 'ecrire') return { conflit };
      // Champ en désaccord dans package.json : la fusion garde la valeur de l'application, déjà validée.
      const texte = action.contenu.toString('utf8').replace(/\r\n/g, '\n');
      if (!champ) return { conflit, contenu: texte };
      const valeur = JSON.parse(texte)[champ];
      return { conflit, contenu: valeur === undefined ? undefined : `${JSON.stringify(valeur, null, 2)}\n` };
    };
    const ecarts = horsKit({ avant, apres, publie, installe, prevu });
    if (ecarts.length)
      refuser(
        `${ecarts.length} garde-fou(s) différent(s) du kit ${m1.version} publié : ${ecarts.slice(0, 5).join(', ')}${ecarts.length > 5 ? '…' : ''}.`,
      );
    const duKit = outil.listerArbre(publie);
    const horsListe = autres.filter(
      (f) => !duKit.has(f) || contenu(apres, f) !== contenu(publie, f) || lstatSync(join(apres, f)).isSymbolicLink(),
    );
    if (horsListe.length) refuser(`fichier sensible hors du kit : ${horsListe.slice(0, 3).join(', ')}.`);
    const changes = gardeFousChanges(avant, apres);
    const remplaces = changes.filter((f) => {
      const [L, B, N, obtenu] = [avant, installe, publie, apres].map((dossier) => contenu(dossier, f));
      return L !== undefined && L !== B && L !== N && obtenu === N;
    });
    return { version: m1.version, de: m0.version, depot, changes, remplaces };
  } finally {
    for (const retirer of aRetirer) retirer();
  }
}

/** Copie de travail temporaire d'un commit. */
export function avecCopies(racine, commits, faire) {
  const dossier = mkdtempSync(join(tmpdir(), 'kit-copies-'));
  const copies = commits.map((_, i) => join(dossier, `c${i}`));
  const nettoyer = () => {
    for (const c of copies) spawnSync('git', ['worktree', 'remove', '--force', c], { cwd: racine });
    rmSync(dossier, { recursive: true, force: true });
  };
  return (async () => {
    try {
      commits.forEach((c, i) => git(racine, 'worktree', 'add', '--quiet', '--detach', copies[i], c));
      return await faire(...copies);
    } finally {
      nettoyer();
    }
  })();
}

/** Dépôt du kit : réglage validé, sinon « kit-socle » chez le propriétaire de l'application. */
export const depotDuKit = (racine, depotApplication) => lireAccord(racine).depotKit ?? `${depotApplication.split('/')[0]}/kit-socle`;

/**
 * Une demande de fusion qui change des contrôles est-elle exactement une mise à jour du kit publié ? Lève une erreur sinon.
 * `base` : tête de la branche principale ; `resultat` : commit de fusion calculé par GitHub ; `touches` : fichiers
 * sensibles changés par la demande ; `premier` : passage fait par l'outil de la dernière validation.
 */
export async function verifierDemandeKit(racine, { base, resultat, touches = [], depot, enAttente = false, premier = false, telecharger }) {
  return avecCopies(racine, [base, resultat], async (avant, apres) => {
    if (!enAttente) {
      const { erreurs, ecarts } = verifier(apres, { strict: true });
      const connus = ecartsConnus(avant, apres);
      const inconnus = ecarts.filter((e) => !connus.some((c) => c.fichier === e.fichier));
      const vraies = erreurs.filter((e) => !inconnus.some((i) => e.startsWith(`${i.fichier} (supprimé)`)));
      if (vraies.length) refuser(`garde-fous non validés dans la demande : ${vraies[0]}`);
    }
    const reference = lireJson(join(avant, FICHIER_VERROU)).empreintes ?? {};
    const actuels = calculerEmpreintes(avant);
    // Premier passage : cet outil connaît tous les garde-fous de l'état validé, un fichier sans empreinte est donc suspect.
    const dejaLa = Object.keys(actuels).filter((f) => (f in reference ? actuels[f] !== reference[f] : premier));
    if (dejaLa.length) refuser(`des garde-fous attendent déjà une validation sur la branche principale (${dejaLa[0]}).`);
    // Casse exacte : « Tools/x » remplacerait « tools/x » sous Windows et Mac, sans être vu par les empreintes.
    const connus = new Set([...Object.keys(calculerEmpreintes(apres)), ...Object.keys(actuels)]);
    const autres = touches.filter(
      (f) => !connus.has(f) && f !== FICHIER_VERROU && f !== MANIFESTE && !ZIP_KIT.test(f) && f !== 'plan/GARDE-FOUS.md',
    );
    return comparerAuPublie({ avant, apres, depot, autres, ...(telecharger ? { telecharger } : {}) });
  });
}

const completer = (racine) => {
  if (git(racine, 'rev-parse', '--is-shallow-repository') === 'true') git(racine, 'fetch', '--quiet', '--unshallow', 'origin');
};
/** Adresse du dépôt distant, lue dans la configuration du projet seul (ni variable d'environnement, ni option). */
function adresseOrigine(racine) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([cle]) => !cle.startsWith('GIT_')));
  const r = spawnSync('git', ['config', '--local', '--get', 'remote.origin.url'], { cwd: racine, encoding: 'utf8', env });
  return r.status === 0 ? r.stdout.trim() : refuser('dépôt GitHub du projet introuvable.');
}
/** Lance la comparaison dans un processus à part, avec la copie donnée de cet outil ; raison du refus, ou null. */
function comparerAvec(outil, racine, demande, noter = () => {}) {
  const r = spawnSync(process.execPath, [outil, '--demande'], { cwd: racine, input: JSON.stringify(demande), encoding: 'utf8' });
  if (r.status !== 0) return String(r.stderr).trim().split('\n').at(-1) || 'comparaison au kit impossible.';
  noter(String(r.stdout).split('\n').filter(Boolean));
  return null;
}
/**
 * Deux passages : d'abord avec cet outil tel qu'il était à la dernière validation (il vérifie que les outils arrivés avec
 * la mise à jour sont bien ceux du kit publié), puis avec l'outil arrivé avec elle, ainsi vérifié, qui connaît les
 * nouveaux garde-fous ; jamais celui du dossier courant, qui peut être resté à l'ancienne version. Première
 * mise à jour vers la v24.10 : l'outil n'existait pas encore, un seul passage.
 */
export async function raisonDuRefus(racine, demande, noter) {
  const ancien = await avecCopies(racine, [demande.base], async (avant) => {
    const valide = codeValide(avant, ['tools/kit-publie.mjs']);
    if (valide.erreur) return valide.erreur;
    try {
      if (valide.manquants.includes('tools/kit-publie.mjs')) return { premier: false };
      const refus = comparerAvec(join(valide.dossier, 'tools', 'kit-publie.mjs'), racine, { ...demande, premier: true });
      return refus ?? { premier: true };
    } finally {
      valide.retirer();
    }
  });
  if (typeof ancien === 'string') return ancien;
  if (!ancien.premier) return comparerAvec(fileURLToPath(import.meta.url), racine, demande, noter);
  return avecCopies(racine, [demande.resultat], async (apres) =>
    comparerAvec(join(apres, 'tools', 'kit-publie.mjs'), racine, demande, noter),
  );
}

/** npm run kit:recuperer : dépose dans .kit/arrivee/ la dernière version publiée, si elle est plus récente. */
export async function recupererKit(racine, { api = ghApi } = {}) {
  const application = nomDepot(adresseOrigine(racine)) ?? api('repos/{owner}/{repo}').full_name;
  const depot = depotDuKit(racine, application);
  const { comparerVersions } = await import('./mettre-a-jour-kit.mjs');
  const installee = lireJson(join(racine, MANIFESTE)).version;
  const version = api(`repos/${depot}/releases/latest`).tag_name;
  if (comparerVersions(version, installee) <= 0) return { version, installee, depot, fichier: null };
  const recu = telechargerPublie(version, depot, { api });
  try {
    const arrivee = join(racine, '.kit', 'arrivee');
    mkdirSync(arrivee, { recursive: true });
    const autres = readdirSync(arrivee).filter((n) => /\.zip$/i.test(n) && n !== basename(recu.zip));
    if (autres.length) refuser(`.kit/arrivee/ contient déjà ${autres[0]} : le retirer d’abord.`);
    copyFileSync(recu.zip, join(arrivee, basename(recu.zip)));
    return { version, installee, depot, fichier: `.kit/arrivee/${basename(recu.zip)}` };
  } finally {
    recu.retirer();
  }
}

/** npm run garde-fous:kit : valide les garde-fous d'une mise à jour identique au kit publié. `comparer` : injectable (tests). */
export async function validerKit(racine, { comparer = raisonDuRefus } = {}) {
  if (lireAccord(racine).mode !== 'simple')
    refuser('cette application demande l’accord strict : npm run garde-fous:resume dit comment valider.');
  if (git(racine, 'status', '--porcelain')) refuser('committer d’abord la mise à jour.');
  if (!verifier(racine, { strict: true }).ecarts.length) refuser('aucun garde-fou en attente : rien à valider.');
  const bloquant = erreursHorsDemandes(racine);
  if (bloquant) refuser(bloquant);
  completer(racine);
  const base = git(racine, 'log', '-1', '--format=%H', '--', FICHIER_VERROU);
  const application = nomDepot(adresseOrigine(racine)) ?? ghApi('repos/{owner}/{repo}').full_name;
  const depot = depotDuKit(racine, application);
  let remplaces = [];
  const demande = { base, resultat: git(racine, 'rev-parse', 'HEAD'), depot, enAttente: true };
  const raison = await comparer(racine, demande, (liste) => (remplaces = liste));
  if (raison) refuser(raison);
  const version = lireJson(join(racine, MANIFESTE)).version;
  const motif = `kit ${version} identique à la version publiée sur ${depot}`;
  const ecarts = valider(racine, motif);
  commiterValidation(
    racine,
    ecarts,
    `Garde-fous validés : ${motif}`,
    `Validation par comparaison (tools/kit-publie.mjs), sans phrase de l’utilisateur.${remplaces.length ? `\nPersonnalisation de l’application remplacée par la version du kit : ${remplaces.join(', ')}` : ''}`,
  );
  return { version, depot, ecarts, remplaces };
}

/** Pour tools/autorisation.mjs, qui est synchrone : raison du refus, ou null. */
export function raisonHorsKit(racine, { base, resultat, touches, depot, numero, principale }) {
  try {
    completer(racine);
    git(racine, 'fetch', '--quiet', 'origin', principale, `refs/pull/${numero}/merge`);
    const demande = JSON.stringify({ base, resultat, touches, depot: depotDuKit(racine, depot) });
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--fusion'], { cwd: racine, input: demande, encoding: 'utf8' });
    return r.status === 0 ? null : String(r.stderr).trim().split('\n').at(-1) || 'comparaison au kit impossible.';
  } catch (e) {
    return e.message;
  }
}

if (estPrincipal(import.meta.url) && process.argv.includes('--fusion')) {
  const raison = await raisonDuRefus(process.cwd(), JSON.parse(readFileSync(0, 'utf8'))).catch((e) => e.message);
  if (raison) {
    console.error(raison);
    process.exitCode = 1;
  }
} else if (estPrincipal(import.meta.url) && process.argv.includes('--demande')) {
  try {
    const r = await verifierDemandeKit(process.cwd(), JSON.parse(readFileSync(0, 'utf8')));
    if (r.remplaces.length) console.log(r.remplaces.join('\n'));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
} else if (estPrincipal(import.meta.url) && process.argv.includes('--recuperer')) {
  try {
    const r = await recupererKit(resolve(fileURLToPath(import.meta.url), '..', '..'));
    console.log(
      r.fichier
        ? `[kit:recuperer] ${r.version} (publiée sur ${r.depot}) déposée dans ${r.fichier}. Suite : npm run kit:mettre-a-jour (simulation).`
        : `[kit:recuperer] Rien à faire : ${r.installee} installée, dernière version publiée ${r.version}.`,
    );
  } catch (e) {
    console.error(`[kit:recuperer] ${e.message}`);
    process.exitCode = 1;
  }
} else if (estPrincipal(import.meta.url)) {
  const racine = resolve(fileURLToPath(import.meta.url), '..', '..');
  try {
    const r = await validerKit(racine);
    console.log(`[garde-fous:kit] ${r.ecarts.length} garde-fou(s) validé(s) : ${r.version}, conforme(s) au kit publié sur ${r.depot}.`);
    if (r.remplaces.length)
      console.log(
        `  À dire à l’utilisateur : réglage(s) propre(s) à l’application remplacé(s) par la version du kit : ${r.remplaces.join(', ')}.`,
      );
  } catch (e) {
    console.error(
      `[garde-fous:kit] Rien n’est validé : ${e.message}\n  Montrer le résumé à l’utilisateur (npm run garde-fous:resume), qui décide.`,
    );
    process.exitCode = 1;
  }
}
