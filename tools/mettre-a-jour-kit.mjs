// Met à jour le kit d'une application construite avec lui (v16 et suivantes) :
//   npm run kit:mettre-a-jour -- [<nouveau zip>]                 simulation : rapport seul, rien n'est écrit (défaut)
//   npm run kit:mettre-a-jour -- [<nouveau zip>] --appliquer     applique, après le même rapport
//     --garder <chemin> / --prendre <chemin>   arbitrage d'un fichier retouché (répétable)
//     --ancien <zip>                           zip de la version installée, s'il manque dans .kit/
//     --forcer                                 passe outre les prérequis (dépôt non commité, garde-fous, version)
//     --sans-installer                         n'enchaîne pas npm install ni l'installation du navigateur de test
//     --migrer                                 (V3) applique aussi les nouvelles migrations : npm run supabase:migrer
//   npm run kit:mettre-a-jour -- --rattrapage <zip d'origine>   crée le manifeste d'une application installée avant la v16
// Nouveau zip par défaut : le seul .zip de .kit/arrivee/, sinon le seul kit-socle-application-*.zip posé à la racine.
//
// Principe : les deux versions du kit (installée et nouvelle) sont préparées à part, avec la même variante et les mêmes
// modules optionnels que l'application. Chaque fichier du kit est alors classé :
//   - non retouché par l'application → remplacé par la nouvelle version (ou supprimé s'il a quitté le kit) ;
//   - retouché → fusion à trois versions (git merge-file), sinon conflit : version locale gardée, nouvelle version et
//     fusion proposée posées dans .kit/conflits/ pour arbitrage ;
//   - package.json, config/modeles.json → fusion champ par champ : les choix de l'application gagnent ;
//   - fichiers de l'application (modules métier, SPEC, plan, décisions…) → jamais touchés.
// Puis : adaptations des versions franchies (tools/migrations/<version>.mjs de la nouvelle version), documents de
// conformité, manifeste. Puis, automatiquement (v22.3) : npm install si les dépendances ont changé, navigateur de test
// si la version de Playwright a changé, liste des nouvelles migrations V3 (appliquées seulement avec --migrer, car elles
// touchent la vraie base). Restent à faire, affichés à la fin : validation des garde-fous par un humain, npm run
// check:lot (il exige cette validation), commit.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const DOSSIER_KIT = '.kit';
const FICHIER_MANIFESTE = '.kit/manifeste.json';
/** Plus ancienne version du kit dont la mise à jour est garantie (essais de bout en bout à chaque livraison). */
export const VERSION_MINIMALE = 'v12.2';
const TROP_ANCIENNE = (v) =>
  `Kit ${v} : la mise à jour automatique est garantie à partir de la ${VERSION_MINIMALE} seulement. Repartez d’un kit neuf et reportez-y vos modules, docs/ et plan/ (docs/GUIDE.md § 7, « Changer de variante après coup », même méthode).`;
const MOTIF_ZIP = /^kit-socle-application-(v\d+(?:\.\d+)*)\.zip$/i;

/** Jamais comparés : générés, propres à la machine, ou outillage de la mise à jour. */
const EXCLUS = [
  'node_modules/',
  '.git/',
  '.claude/worktrees/',
  '.kit/',
  'variantes/',
  'docs/conformite/',
  'dist/',
  'coverage/',
  'reports/',
  'test-results/',
  'playwright-report/',
  'garde-fous.lock.json',
];
/** Fournis par le kit au départ, puis propriété de l'application : jamais mis à jour. */
export const APPLICATION = [
  'CADRAGE.md',
  'README.md',
  'LICENSE',
  'NOTICE',
  'docs/cadrage/REPONSES.md',
  'docs/references/',
  'docs/SPEC.md',
  'docs/DECISIONS.md',
  'src/parametres.ts',
  'plan/PROGRESS.md',
  'plan/JOURNAL.md',
  'plan/BLOCKERS.md',
  'plan/LECONS.md',
  'plan/GARDE-FOUS.md',
  'plan/relectures/',
  'plan/tasks/',
  'plan/mises-a-jour/',
];
/** Fusionnés champ par champ (JSON). */
export const FUSION_JSON = ['package.json', 'config/modeles.json'];

const correspond = (chemin, liste) => liste.some((m) => (m.endsWith('/') ? chemin.startsWith(m) : chemin === m));
export const estSuivi = (chemin) =>
  !correspond(chemin, EXCLUS) && !correspond(chemin, APPLICATION) && !(chemin.indexOf('/') < 0 && MOTIF_ZIP.test(chemin));

// ---------------------------------------------------------------------------------------------------------------------
// Zip (lecture seule, sans dépendance : méthodes « stocké » et « deflate »)

export function lireZip(tampon) {
  let fin = -1;
  for (let i = tampon.length - 22; i >= Math.max(0, tampon.length - 65557); i--)
    if (tampon.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  if (fin < 0) throw new Error('zip illisible (fin du répertoire introuvable).');
  const total = tampon.readUInt16LE(fin + 10);
  let p = tampon.readUInt32LE(fin + 16);
  const fichiers = new Map();
  for (let n = 0; n < total; n++) {
    if (tampon.readUInt32LE(p) !== 0x02014b50) throw new Error('zip illisible (répertoire central).');
    const methode = tampon.readUInt16LE(p + 10);
    const taille = tampon.readUInt32LE(p + 20);
    const lgNom = tampon.readUInt16LE(p + 28);
    const lgExtra = tampon.readUInt16LE(p + 30);
    const lgCommentaire = tampon.readUInt16LE(p + 32);
    const local = tampon.readUInt32LE(p + 42);
    const nom = tampon
      .subarray(p + 46, p + 46 + lgNom)
      .toString('utf8')
      .split('\\')
      .join('/');
    p += 46 + lgNom + lgExtra + lgCommentaire;
    if (nom.endsWith('/')) continue;
    if (nom.startsWith('/') || /^[a-z]:/i.test(nom) || nom.split('/').includes('..'))
      throw new Error(`zip refusé : chemin dangereux « ${nom} ».`);
    const debut = local + 30 + tampon.readUInt16LE(local + 26) + tampon.readUInt16LE(local + 28);
    const donnees = tampon.subarray(debut, debut + taille);
    if (methode === 0) fichiers.set(nom, Buffer.from(donnees));
    else if (methode === 8) fichiers.set(nom, inflateRawSync(donnees));
    else throw new Error(`zip : compression ${methode} non gérée (${nom}).`);
  }
  // Zip fait depuis l'explorateur : tout est dans un dossier de premier niveau ; on le retire.
  const noms = [...fichiers.keys()];
  const premier = noms[0]?.split('/')[0];
  if (premier && !fichiers.has('package.json') && noms.every((n) => n.startsWith(`${premier}/`)))
    return new Map(noms.map((n) => [n.slice(premier.length + 1), fichiers.get(n)]));
  return fichiers;
}

function extraireZip(cheminZip, dossier) {
  const fichiers = lireZip(readFileSync(cheminZip));
  for (const [nom, contenu] of fichiers) {
    const cible = join(dossier, nom);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, contenu);
  }
  return fichiers;
}

// ---------------------------------------------------------------------------------------------------------------------
// Versions

export function versionDeZip(cheminZip, fichiers) {
  const kit = fichiers?.get('kit.json');
  if (kit)
    try {
      const v = JSON.parse(kit.toString('utf8')).version;
      if (v) return String(v).toLowerCase();
    } catch {
      // kit.json illisible : nom du zip.
    }
  return MOTIF_ZIP.exec(basename(cheminZip))?.[1]?.toLowerCase() ?? null;
}

const nombres = (v) =>
  String(v)
    .replace(/^v/i, '')
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
/** < 0 si a précède b (v12.2 < v13 < v13.1 < v14). */
export function comparerVersions(a, b) {
  const x = nombres(a);
  const y = nombres(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x.at(i) ?? 0) !== (y.at(i) ?? 0)) return (x.at(i) ?? 0) - (y.at(i) ?? 0);
  return 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// Préparation d'une version du kit, comme dans l'application (variante et modules optionnels)

function lancerNode(script, args, cwd) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  if (r.status !== 0) throw new Error(`${script} ${args.join(' ')} a échoué :\n${(r.stderr || r.stdout || '').trim()}`);
}

export async function preparer(cheminZip, { variante, modules = [] }, { prettier = null } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'kit-'));
  const fichiers = extraireZip(cheminZip, dossier);
  if (variante && existsSync(join(dossier, 'variantes'))) lancerNode('tools/appliquer-variante.mjs', [variante], dossier);
  const notes = [];
  if (modules.length) {
    const outil = join(dossier, 'tools', 'module-optionnel.mjs');
    if (!existsSync(outil)) notes.push(`modules optionnels non préparés (${modules.join(', ')}) : outil absent de cette version.`);
    else {
      const { installer } = await import(pathToFileURL(outil).href);
      for (const m of modules) installer(dossier, m);
      if (prettier) spawnSync(process.execPath, [prettier, '--write', '--log-level', 'silent', 'src/modules/index.ts'], { cwd: dossier });
    }
  }
  return { dossier, version: versionDeZip(cheminZip, fichiers), notes };
}

/** Fichiers suivis d'un arbre : chemin (« / ») → contenu. */
export function listerArbre(racine, sous = '') {
  const resultat = new Map();
  for (const nom of readdirSync(join(racine, sous))) {
    const chemin = sous ? `${sous}/${nom}` : nom;
    if (correspond(`${chemin}/`, EXCLUS) || correspond(chemin, EXCLUS)) continue;
    if (statSync(join(racine, chemin)).isDirectory()) for (const [c, v] of listerArbre(racine, chemin)) resultat.set(c, v);
    else if (estSuivi(chemin)) resultat.set(chemin, readFileSync(join(racine, chemin)));
  }
  return resultat;
}

// ---------------------------------------------------------------------------------------------------------------------
// Comparaison et fusions

const binaire = (t) => t.subarray(0, 8000).includes(0);
const normaliser = (t) => (binaire(t) ? t : Buffer.from(t.toString('utf8').replace(/\r\n/g, '\n')));
export function egal(a, b) {
  if (a === undefined || b === undefined) return a === b;
  return normaliser(a).equals(normaliser(b));
}
const empreinte = (t) => createHash('sha256').update(normaliser(t)).digest('hex');

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const egalJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Fusion à trois versions d'un objet JSON : la version locale gagne en cas de désaccord (conflit noté). */
export function fusionnerJson(base, local, nouveau, chemin = [], conflits = []) {
  if (egalJson(local, base)) return nouveau;
  if (egalJson(nouveau, base) || egalJson(local, nouveau)) return local;
  if (estObjet(local) && estObjet(nouveau) && (base === undefined || estObjet(base))) {
    const b = base ?? {};
    const resultat = {};
    for (const cle of [...new Set([...Object.keys(local), ...Object.keys(nouveau)])]) {
      const v = fusionnerJson(b[cle], local[cle], nouveau[cle], [...chemin, cle], conflits);
      if (v !== undefined) resultat[cle] = v;
    }
    return resultat;
  }
  conflits.push(chemin.join('.') || '(racine)');
  return local;
}

function fusionTexteJson(chemin, base, local, nouveau) {
  const conflits = [];
  const r = fusionnerJson(
    JSON.parse(base.toString('utf8')),
    JSON.parse(local.toString('utf8')),
    JSON.parse(nouveau.toString('utf8')),
    [],
    conflits,
  );
  if (chemin === 'package.json')
    for (const cle of ['dependencies', 'devDependencies'])
      if (estObjet(r[cle])) r[cle] = Object.fromEntries(Object.entries(r[cle]).sort(([a], [b]) => a.localeCompare(b)));
  return { contenu: Buffer.from(`${JSON.stringify(r, null, 2)}\n`), conflits };
}

/** Fusion de texte à trois versions (git merge-file) : { contenu, conflits } ; null si git est indisponible. */
export function fusionTexte(base, local, nouveau, { diff3 = false } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'fusion-'));
  try {
    const f = (n, c) => (writeFileSync(join(dossier, n), normaliser(c)), join(dossier, n));
    const r = spawnSync(
      'git',
      [
        'merge-file',
        '-p',
        ...(diff3 ? ['--diff3'] : []),
        '-L',
        'application',
        '-L',
        'kit installé',
        '-L',
        'nouveau kit',
        f('l', local),
        f('b', base),
        f('n', nouveau),
      ],
      { encoding: 'buffer' },
    );
    if (r.error || r.status === null || r.status < 0 || r.status > 127) return null;
    return { contenu: r.stdout, conflits: r.status };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/**
 * Registre des modules (`src/modules/index.ts`) écrit un module par ligne, comme le fait « nouveau-module » depuis la v17
 * (même règle que tools/module-optionnel.mjs, recopiée ici : l'outil doit pouvoir tourner seul, hors du projet). Appliqué
 * à la version d'origine et à celle de l'application avant la fusion : sans cela, tout module ajouté sur une seule ligne
 * entrerait en conflit avec le nouveau format.
 */
export const REGISTRE = 'src/modules/index.ts';
const REGISTRE_COMMENTAIRE =
  '// Un module par ligne : chaque nouveau module ajoute une ligne (fusion sans conflit en construction parallèle).\n// prettier-ignore\n';
export const ELEMENT_DU_REGISTRE = /^(\.\.\.)?[\w$.]+$/;
export function registreParLigne(texte) {
  const tableau = /(export const (?:MODULES|modules):[^=]*=\s*\[)([^\]]*)(\];)/;
  const trouve = tableau.exec(texte);
  const elements = trouve
    ? trouve[2]
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean)
    : [];
  // Registre absent ou atypique (commentaire, expression dans la liste) : laissé tel quel, la fusion normale s'en charge.
  if (!trouve || !elements.every((e) => ELEMENT_DU_REGISTRE.test(e))) return texte;
  return texte
    .replace(tableau, (m, debut, contenu, fin) => `${debut}\n${elements.map((e) => `  ${e},`).join('\n')}\n${fin}`)
    .replace(/(^|\n)(export const (?:MODULES|modules):)/, (m, debut, decl, position, tout) =>
      tout.slice(0, position).endsWith('// prettier-ignore') ? m : `${debut}${REGISTRE_COMMENTAIRE}${decl}`,
    );
}

/**
 * Après une fusion de code : retire les lignes d'import identiques en double (l'application et le kit ont ajouté le même
 * import à deux endroits ; deux imports identiques ne compilent jamais).
 */
export function sansImportsEnDouble(chemin, contenu) {
  if (!/\.(m|c)?[jt]sx?$/.test(chemin)) return contenu;
  const vus = new Set();
  const lignes = contenu.toString('utf8').split('\n');
  const garde = lignes.filter((l) => {
    if (!/^import .+ from ['"][^'"]+['"];$/.test(l)) return true;
    if (vus.has(l)) return false;
    vus.add(l);
    return true;
  });
  return garde.length === lignes.length ? contenu : Buffer.from(garde.join('\n'), 'utf8');
}

/**
 * Bloc ajouté à l'identique par l'application et par le kit (v24.9), au même endroit à une ligne près : la fusion le garde deux
 * fois, sans conflit. Retire la copie en trop : au moins 3 lignes non vides, absentes de la version d'origine, présentes
 * une seule fois de chaque côté et deux fois dans le résultat. Entre les deux copies, garde celle placée comme dans le kit.
 */
export function sansBlocEnDouble(chemin, base, local, nouveau, contenu) {
  if (!/\.(m|c)?[jt]sx?$/.test(chemin)) return contenu;
  const lire = (t) => t.toString('utf8').replace(/\r\n/g, '\n').split('\n');
  const lignes = lire(contenu);
  if (lignes.length > 5000) return contenu;
  const cote = (t) => `\n${lire(t).join('\n')}\n`;
  const [b, l, n] = [cote(base), cote(local), cote(nouveau)];
  const fois = (texte, bloc) => texte.split(`\n${bloc}\n`).length - 1;
  for (let i = 0; i < lignes.length; i++) {
    if (!lignes[i].trim()) continue;
    for (let j = i + 3; j < lignes.length; j++) {
      if (lignes[j] !== lignes[i]) continue;
      let k = 0;
      while (i + k < j && j + k < lignes.length && lignes[i + k] === lignes[j + k]) k++;
      while (k > 0 && !lignes[i + k - 1].trim()) k--;
      const bloc = lignes.slice(i, i + k);
      if (bloc.filter((x) => x.trim()).length < 3) continue;
      // Copies voisines seulement (lignes vides entre elles) : plus loin, le même bloc peut être voulu aux deux endroits.
      if (lignes.slice(i + k, j).some((x) => x.trim())) continue;
      const texte = bloc.join('\n');
      if (fois(b, texte) !== 0 || fois(l, texte) !== 1 || fois(n, texte) !== 1) continue;
      const sans = (debut) => {
        const vide = lignes[debut + k] === '' ? 1 : 0; // ligne vide qui suivait la copie
        return [...lignes.slice(0, debut), ...lignes.slice(debut + k + vide)].join('\n');
      };
      const voisin = (debut) => (n.includes(`\n${[...lignes.slice(debut - 1, debut), ...bloc].join('\n')}\n`) ? 1 : 0);
      return Buffer.from(sans(voisin(j) > voisin(i) ? i : j), 'utf8');
    }
  }
  return contenu;
}

/**
 * Conflit où l'application n'a fait qu'AJOUTER des lignes juste avant ou juste après un passage que le kit a changé
 * (cas typique : droits d'un module ajoutés par « nouveau-module » à la matrice de test du socle). Chaque conflit est
 * résolu en reportant ces lignes ajoutées sur la version du kit. Renvoie le contenu, ou null si un conflit touche des
 * lignes du kit modifiées par l'application (à arbitrer par un humain).
 */
export function reporterAjouts(base, local, nouveau) {
  const fusion = fusionTexte(base, local, nouveau, { diff3: true });
  if (!fusion || fusion.conflits === 0) return null;
  const lignes = fusion.contenu.toString('utf8').split('\n');
  const sortie = [];
  for (let i = 0; i < lignes.length; i++) {
    if (!lignes[i].startsWith('<<<<<<< ')) {
      sortie.push(lignes[i]);
      continue;
    }
    const app = [];
    const anc = [];
    const kit = [];
    let zone = app;
    for (i++; i < lignes.length && !lignes[i].startsWith('>>>>>>> '); i++) {
      if (lignes[i].startsWith('||||||| ')) zone = anc;
      else if (lignes[i] === '=======') zone = kit;
      else zone.push(lignes[i]);
    }
    if (i >= lignes.length || anc.length === 0 || app.length <= anc.length) return null;
    const debut = anc.every((l, k) => app[k] === l);
    const fin = anc.every((l, k) => app[app.length - anc.length + k] === l);
    if (debut) sortie.push(...kit, ...app.slice(anc.length));
    else if (fin) sortie.push(...app.slice(0, app.length - anc.length), ...kit);
    else return null;
  }
  return Buffer.from(sortie.join('\n'), 'utf8');
}

/** Commentaires qui pilotent un outil (TypeScript, ESLint, Prettier, Vitest, couverture) : comptés comme du code. */
const DIRECTIVE = /@ts-|eslint|prettier-ignore|@vitest|istanbul|c8 ignore|v8 ignore|@jsx|webpack|^\/\/\//;

/** Nombre de backticks non échappés d'une ligne (parité : dans un gabarit `...` multi-lignes ou non). */
function backticks(ligne) {
  let n = 0;
  for (let i = 0; i < ligne.length; i++) if (ligne[i] === '`' && ligne[i - 1] !== '\\') n++;
  return n;
}

/**
 * Lignes de code d'un fichier, sans les commentaires qui occupent une ligne entière ni les lignes vides ; `null` si le
 * découpage n'est pas sûr (gabarit non refermé, code après la fin d'un bloc de commentaire). Les blancs à l'intérieur
 * d'une ligne sont gardés (ils comptent dans une chaîne) ; les lignes d'un gabarit multi-lignes sont gardées telles quelles.
 */
function lignesDeCode(texte) {
  const code = [];
  let bloc = false;
  let gabarit = false;
  for (const brute of texte.split(/\r?\n/)) {
    const t = brute.trim();
    if (gabarit) {
      code.push(brute);
      if (backticks(brute) % 2) gabarit = false;
      continue;
    }
    if (bloc) {
      if (DIRECTIVE.test(t)) return null;
      const f = t.indexOf('*/');
      if (f >= 0) {
        if (t.slice(f + 2).trim()) return null;
        bloc = false;
      }
      continue;
    }
    if (!t) continue;
    if (t.startsWith('//') && !DIRECTIVE.test(t)) continue;
    if (t.startsWith('/*') && !DIRECTIVE.test(t)) {
      const f = t.indexOf('*/', 2);
      if (f < 0) {
        bloc = true;
        continue;
      }
      if (!t.slice(f + 2).trim()) continue;
    }
    code.push(t);
    if (backticks(t) % 2) gabarit = true;
  }
  return bloc || gabarit ? null : code;
}

/**
 * Vrai si deux versions d'un fichier de code de l'application (`src/**`, ts, tsx, js, mjs) ne diffèrent que par des
 * commentaires occupant des lignes entières, des lignes vides ou l'indentation. Prudent : une directive en commentaire
 * (`@ts-expect-error`, `eslint-disable`, `///`…) compte comme du code ; un commentaire en fin de ligne aussi ; au
 * moindre doute (gabarit multi-lignes mal refermé), réponse « non » et le conflit reste à arbitrer.
 */
export function memeCode(chemin, a, b) {
  if (!/^src\/.+\.(tsx?|m?js)$/.test(chemin)) return false;
  const la = lignesDeCode(a);
  const lb = lignesDeCode(b);
  if (!la || !lb) return false;
  return la.join('\n') === lb.join('\n');
}

/**
 * Classe chaque fichier du kit (installé ∪ nouveau) d'après la version locale.
 * Actions : ecrire (contenu), supprimer, garder, conflit. Types (pour le rapport) : ajoute, remplace, supprime, fusionne,
 * json, conflit, retouche-retire, supprime-par-application, verrou-npm.
 */
export function classer({ base, nouveau, lireLocal, garder = new Set(), prendre = new Set() }) {
  const actions = [];
  const chemins = [...new Set([...base.keys(), ...nouveau.keys()])].sort();
  let inchanges = 0;
  for (const chemin of chemins) {
    let B = base.get(chemin);
    const N = nouveau.get(chemin);
    let L = lireLocal(chemin);
    if (chemin === REGISTRE && N !== undefined && N.toString('utf8').includes('// prettier-ignore')) {
      const parLigne = (x) => (x === undefined || x === null ? x : Buffer.from(registreParLigne(x.toString('utf8')), 'utf8'));
      B = parLigne(B);
      L = parLigne(L);
    }
    if (chemin === REGISTRE && L !== undefined && L !== null && !egal(L, lireLocal(chemin)) && (egal(B, N) || egal(L, N))) {
      actions.push({ chemin, action: 'ecrire', contenu: L, type: 'fusionne', detail: 'registre écrit un module par ligne (v17)' });
      continue;
    }
    if (egal(B, N) || egal(L, N)) {
      inchanges++;
      continue;
    }
    if (garder.has(chemin)) {
      actions.push({ chemin, action: 'garder', type: 'arbitre', detail: 'version de l’application gardée (--garder)' });
      continue;
    }
    if (prendre.has(chemin)) {
      actions.push(
        N === undefined
          ? { chemin, action: 'supprimer', type: 'arbitre', detail: 'retiré (--prendre)' }
          : { chemin, action: 'ecrire', contenu: N, type: 'arbitre', detail: 'version du kit prise (--prendre)' },
      );
      continue;
    }
    if (egal(L, B)) {
      if (N === undefined) actions.push({ chemin, action: 'supprimer', type: 'supprime' });
      else actions.push({ chemin, action: 'ecrire', contenu: N, type: L === undefined ? 'ajoute' : 'remplace' });
      continue;
    }
    if (chemin === 'package-lock.json') {
      actions.push({ chemin, action: 'garder', type: 'verrou-npm', detail: 'recalculé par npm install' });
      continue;
    }
    if (L === undefined) {
      actions.push({
        chemin,
        action: 'garder',
        type: 'supprime-par-application',
        detail: 'supprimé par l’application, modifié par le kit',
        nouveau: N,
      });
      continue;
    }
    if (N === undefined) {
      actions.push({ chemin, action: 'garder', type: 'retouche-retire', detail: 'retiré du kit, gardé car retouché par l’application' });
      continue;
    }
    if (!binaire(L) && !binaire(N) && memeCode(chemin, L.toString('utf8'), N.toString('utf8'))) {
      actions.push({ chemin, action: 'ecrire', contenu: N, type: 'fusionne', detail: 'seuls des commentaires diffèrent : version du kit' });
      continue;
    }
    if (FUSION_JSON.includes(chemin) && B !== undefined) {
      try {
        const { contenu, conflits } = fusionTexteJson(chemin, B, L, N);
        actions.push({
          chemin,
          action: 'ecrire',
          contenu,
          type: 'json',
          detail: conflits.length ? `champs gardés (désaccord) : ${conflits.join(', ')}` : 'fusionné champ par champ',
          conflitsJson: conflits,
        });
        continue;
      } catch {
        // JSON illisible : traité comme du texte.
      }
    }
    if (B === undefined || binaire(L) || binaire(N)) {
      actions.push({
        chemin,
        action: 'conflit',
        type: 'conflit',
        detail: B === undefined ? 'ajouté des deux côtés' : 'fichier binaire',
        nouveau: N,
      });
      continue;
    }
    const fusion = fusionTexte(B, L, N);
    const reporte = fusion && fusion.conflits > 0 ? reporterAjouts(B, L, N) : null;
    if (fusion && fusion.conflits === 0) {
      const fusionne = sansImportsEnDouble(chemin, fusion.contenu);
      const contenu = sansBlocEnDouble(chemin, B, L, N, fusionne);
      const detail = contenu === fusionne ? {} : { detail: 'bloc ajouté à l’identique des deux côtés, gardé une fois (à vérifier)' };
      actions.push({ chemin, action: 'ecrire', contenu, type: 'fusionne', ...detail });
    }
    if (fusion && fusion.conflits === 0) continue;
    if (reporte)
      actions.push({
        chemin,
        action: 'ecrire',
        contenu: sansBlocEnDouble(chemin, B, L, N, sansImportsEnDouble(chemin, reporte)),
        type: 'fusionne',
        detail: 'lignes ajoutées par l’application reportées sur la version du kit (à vérifier)',
        reporte: true,
      });
    else
      actions.push({
        chemin,
        action: 'conflit',
        type: 'conflit',
        detail: fusion ? `${fusion.conflits} zone(s) en conflit` : 'git indisponible pour fusionner',
        nouveau: N,
        fusion: fusion?.contenu,
      });
  }
  return { actions, inchanges };
}

// ---------------------------------------------------------------------------------------------------------------------
// Rapport

const LIBELLES = {
  ajoute: 'Ajoutés',
  remplace: 'Remplacés (non retouchés par l’application)',
  supprime: 'Supprimés (retirés du kit)',
  fusionne: 'Fusionnés automatiquement (retouchés par l’application)',
  json: 'Fusionnés champ par champ',
  arbitre: 'Arbitrés',
  conflit: 'À arbitrer : conflit (version de l’application gardée)',
  'supprime-par-application': 'À arbitrer : supprimés par l’application, modifiés par le kit',
  'retouche-retire': 'Retirés du kit mais gardés (retouchés par l’application)',
  'verrou-npm': 'Recalculés par npm install',
};

export function rapport({ de, vers, actions, inchanges, notes = [], appliquee = false }) {
  const lignes = [`# Mise à jour du kit ${de} → ${vers}${appliquee ? '' : ' (simulation)'}`, ''];
  lignes.push(`Fichiers du kit inchangés ou déjà à jour : ${inchanges}.`, '');
  for (const [type, libelle] of Object.entries(LIBELLES)) {
    const liste = actions.filter((a) => a.type === type);
    if (!liste.length) continue;
    lignes.push(`## ${libelle} (${liste.length})`, '');
    for (const a of liste) lignes.push(`- \`${a.chemin}\`${a.detail ? ` : ${a.detail}` : ''}`);
    lignes.push('');
  }
  const aArbitrer = actions.filter((a) => a.type === 'conflit' || a.type === 'supprime-par-application');
  if (aArbitrer.length)
    lignes.push(
      '## Arbitrage',
      '',
      'Pour chaque fichier à arbitrer : **A** garder la version de l’application (`--garder <chemin>`) · **B** prendre celle du kit (`--prendre <chemin>`) · **C** fusion à la main, à partir de `.kit/conflits/<chemin>.fusion` (marques <<<<<<< / >>>>>>>).',
      '',
    );
  if (notes.length) lignes.push('## Notes', '', ...notes.map((n) => `- ${n}`), '');
  return lignes.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// Application

function ecrireFichier(racine, chemin, contenu) {
  const cible = join(racine, chemin);
  mkdirSync(dirname(cible), { recursive: true });
  writeFileSync(cible, contenu);
}

function supprimerFichier(racine, chemin) {
  rmSync(join(racine, chemin), { force: true });
  let dossier = dirname(join(racine, chemin));
  while (resolve(dossier) !== resolve(racine) && existsSync(dossier) && readdirSync(dossier).length === 0) {
    rmdirSync(dossier);
    dossier = dirname(dossier);
  }
}

export function appliquerActions(racine, actions) {
  for (const a of actions) {
    if (a.action === 'ecrire') ecrireFichier(racine, a.chemin, a.contenu);
    else if (a.action === 'supprimer') supprimerFichier(racine, a.chemin);
    else if (a.action === 'conflit' || a.type === 'supprime-par-application') {
      if (a.nouveau) ecrireFichier(racine, join(DOSSIER_KIT, 'conflits', `${a.chemin}.kit`), a.nouveau);
      if (a.fusion) ecrireFichier(racine, join(DOSSIER_KIT, 'conflits', `${a.chemin}.fusion`), a.fusion);
    }
  }
}

/** Adaptations des versions franchies (de, vers] : tools/migrations/<version>.mjs de la nouvelle version, dans l'ordre. */
export async function migrer(racine, dossierNouveau, de, vers, contexte) {
  const dossier = join(dossierNouveau, 'tools', 'migrations');
  if (!existsSync(dossier)) return [];
  const journal = [];
  const versions = readdirSync(dossier)
    .map((n) => /^(v\d+(?:\.\d+)*)\.mjs$/.exec(n)?.[1])
    .filter((v) => v && comparerVersions(v, de) > 0 && comparerVersions(v, vers) <= 0)
    .sort(comparerVersions);
  for (const v of versions) {
    const { migrer: adapter } = await import(pathToFileURL(join(dossier, `${v}.mjs`)).href);
    await adapter({ racine, journal: (m) => journal.push(`${v} : ${m}`), ...contexte });
  }
  return journal;
}

/** Fichiers de l'application (ni dans le kit installé ni dans le nouveau), pour les adaptations. */
function fichiersApplication(racine, kit) {
  return [...listerArbre(racine).keys()].filter((c) => !kit.has(c));
}

/**
 * Inscrit dans plan/GARDE-FOUS.md (« Demandes en attente ») chaque garde-fou changé par la mise à jour, comme le fait
 * l'agent pour toute modification d'un fichier protégé : les contrôles passent alors (« en attente de validation »)
 * et l'humain valide le tout en une fois. Renvoie le nombre de demandes ajoutées.
 */
export function declarerGardeFous(racine, motif) {
  // Jusqu'à ce qu'il ne reste rien : une longue liste pouvait arriver coupée, et ses dernières lignes n'étaient pas inscrites (v24.9).
  let total = 0;
  for (let tour = 0; tour < 20; tour++) {
    const ajoutees = declarerUneFois(racine, motif);
    if (ajoutees === 0) break;
    total += ajoutees;
  }
  return total;
}

const enAttente = (texte) => /^## Demandes en attente[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(texte)?.[1] ?? '';

function declarerUneFois(racine, motif) {
  if (!existsSync(join(racine, 'tools', 'garde-fous.mjs'))) return 0;
  const g = spawnSync(process.execPath, ['tools/garde-fous.mjs'], { cwd: racine, encoding: 'utf8' });
  const ecarts = [
    ...`${g.stdout}\n${g.stderr}`.matchAll(/ERREUR (\S+) \((ajouté|modifié|supprimé)\) — modification d'un garde-fou non déclarée/g),
  ];
  if (ecarts.length === 0) return 0;
  const chemin = join(racine, 'plan', 'GARDE-FOUS.md');
  let texte = existsSync(chemin) ? readFileSync(chemin, 'utf8') : '# Garde-fous\n\n## Demandes en attente\n\n_(aucune)_\n';
  const lignes = [...new Set(ecarts.map((m) => `- \`${m[1]}\` : ${motif} (${m[2]})`))].filter((l) => !enAttente(texte).includes(`${l}\n`));
  if (lignes.length === 0) return 0;
  if (!/^## Demandes en attente/m.test(texte)) texte = `${texte.trimEnd()}\n\n## Demandes en attente\n\n_(aucune)_\n`;
  texte = texte.replace(/(^## Demandes en attente[^\n]*\n)([\s\S]*?)(?=^## |(?![\s\S]))/m, (_, titre, corps) => {
    const existant = corps.replace('_(aucune)_', '').trim();
    return `${titre}\n${existant ? `${existant}\n` : ''}${lignes.join('\n')}\n\n`;
  });
  ecrireFichier(racine, 'plan/GARDE-FOUS.md', texte);
  return lignes.length;
}

// ---------------------------------------------------------------------------------------------------------------------
// Ligne de commande

function lireManifeste(racine) {
  const f = join(racine, FICHIER_MANIFESTE);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
}
function ecrireManifeste(racine, m) {
  mkdirSync(join(racine, DOSSIER_KIT), { recursive: true });
  writeFileSync(join(racine, FICHIER_MANIFESTE), `${JSON.stringify(m, null, 2)}\n`);
  // Application installée avant la v16 : .kit/ n'est pas exclu du contrôle de format du hook de commit.
  const prettier = join(racine, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
  if (existsSync(prettier)) spawnSync(process.execPath, [prettier, '--write', FICHIER_MANIFESTE], { cwd: racine, stdio: 'ignore' });
}
function rangerZip(racine, cheminZip) {
  mkdirSync(join(racine, DOSSIER_KIT), { recursive: true });
  const cible = `${DOSSIER_KIT}/${basename(cheminZip)}`;
  if (resolve(cheminZip) !== resolve(racine, cible)) copyFileSync(cheminZip, join(racine, cible));
  return cible;
}

function options(args) {
  const o = {
    appliquer: false,
    forcer: false,
    installer: true,
    migrer: false,
    garder: new Set(),
    prendre: new Set(),
    ancien: null,
    rattrapage: null,
    zip: null,
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--appliquer') o.appliquer = true;
    else if (a === '--forcer') o.forcer = true;
    else if (a === '--sans-installer') o.installer = false;
    else if (a === '--migrer') o.migrer = true;
    else if (a === '--garder' || a === '--prendre')
      o[a.slice(2)].add(
        String(args[++i] ?? '')
          .split('\\')
          .join('/'),
      );
    else if (a === '--ancien' || a === '--rattrapage') o[a.slice(2)] = args[++i];
    else if (a.startsWith('--')) throw new Error(`Option inconnue : ${a}`);
    else o.zip = a;
  }
  return o;
}

function rattraper(racine, zip) {
  if (lireManifeste(racine)) throw new Error('Manifeste déjà présent (.kit/manifeste.json) : pas de rattrapage.');
  if (!zip || !existsSync(zip)) throw new Error(`Zip d'origine introuvable : ${zip}`);
  const pkg = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8'));
  if (!pkg.variante) throw new Error('Variante absente de package.json (« variante ») : rattrapage impossible.');
  const fichiers = lireZip(readFileSync(zip));
  const modules = [...new Set([...fichiers.keys()].map((n) => /^modules-optionnels\/([^/]+)\//.exec(n)?.[1]).filter(Boolean))].filter((m) =>
    existsSync(join(racine, 'src', 'modules', m)),
  );
  const version = versionDeZip(zip, fichiers);
  if (!version) throw new Error('Version du zip inconnue (ni kit.json ni nom « kit-socle-application-vX.zip »).');
  if (comparerVersions(version, VERSION_MINIMALE) < 0) throw new Error(TROP_ANCIENNE(version));
  const manifeste = {
    version,
    variante: pkg.variante,
    modules: modules.sort(),
    zip: rangerZip(racine, zip),
    installeLe: null,
    misesAJour: [],
    rattrapeLe: new Date().toISOString().slice(0, 10),
  };
  ecrireManifeste(racine, manifeste);
  return manifeste;
}

/** Zip du kit posé à la racine de l'application (habitude prise avant .kit/arrivee/). */
const ZIP_RACINE = /^kit-socle-application-v[\d.]+\.zip$/i;

function zipArrivee(racine) {
  const dossier = join(racine, DOSSIER_KIT, 'arrivee');
  const zips = existsSync(dossier) ? readdirSync(dossier).filter((n) => n.toLowerCase().endsWith('.zip')) : [];
  if (zips.length === 1) return join(dossier, zips[0]);
  const aLaRacine = zips.length === 0 ? readdirSync(racine).filter((n) => ZIP_RACINE.test(n)) : [];
  if (aLaRacine.length === 1) return join(racine, aLaRacine[0]);
  throw new Error(
    `Nouveau zip : déposez-en un seul dans .kit/arrivee/ (trouvés : ${zips.length}${aLaRacine.length ? `, et ${aLaRacine.length} à la racine` : ''}), ou donnez son chemin.`,
  );
}

/** Lance une commande et rend son code (0 = réussi). Remplaçable dans les tests. */
function executerCommande(commande, args, racine) {
  const r = spawnSync(commande, args, { cwd: racine, stdio: 'inherit', shell: process.platform === 'win32' });
  return r.error ? 1 : (r.status ?? 1);
}

/**
 * Faut-il un npm install ? Dépendances, dépendances de développement ou versions forcées (overrides) différentes entre
 * deux package.json (texte ou Buffer). Leçon du terrain (v24.4) : un changement des seuls overrides (uuid, qs) passait
 * pour « dépendances inchangées » et npm ls les montrait « invalid ».
 */
export function dependancesChangent(avant, apres) {
  const trie = (o) =>
    o && typeof o === 'object' && !Array.isArray(o)
      ? Object.fromEntries(
          Object.entries(o)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, trie(v)]),
        )
      : (o ?? null);
  const cle = (t) => {
    if (t === undefined || t === null) return null;
    const p = JSON.parse(t.toString('utf8'));
    return JSON.stringify([trie(p.dependencies ?? {}), trie(p.devDependencies ?? {}), trie(p.overrides ?? {})]);
  };
  return cle(avant) !== cle(apres);
}

/** Version d'une dépendance (dependencies ou devDependencies) dans un package.json (texte ou Buffer). */
function versionDependance(texte, nom) {
  if (!texte) return null;
  const p = JSON.parse(texte.toString('utf8'));
  return p.devDependencies?.[nom] ?? p.dependencies?.[nom] ?? null;
}

/**
 * Étapes qui suivent l'application (v22.3) : installe ce qui doit l'être et liste les migrations V3. Rend les lignes du
 * bilan. `executer(commande, args)` rend le code de sortie.
 */
export function finaliser({ npmInstall, playwrightAvant, playwrightApres, migrations, installer, migrer, executer }) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const lignes = [];
  if (!npmInstall) lignes.push('✓ Dépendances inchangées : pas de npm install.');
  else if (!installer) lignes.push('À faire : npm install (dépendances modifiées).');
  else
    lignes.push(
      executer(npm, ['install', '--no-audit', '--no-fund']) === 0
        ? '✓ npm install fait (dépendances modifiées).'
        : '✗ npm install a échoué : relancez-le à la main, puis corrigez avant de continuer.',
    );
  if (playwrightApres && playwrightApres !== playwrightAvant) {
    if (!installer) lignes.push(`À faire : npx playwright install chromium (Playwright ${playwrightAvant ?? '?'} → ${playwrightApres}).`);
    else
      lignes.push(
        executer(npx, ['playwright', 'install', 'chromium']) === 0
          ? `✓ Navigateur de test installé (Playwright ${playwrightAvant ?? '?'} → ${playwrightApres}).`
          : '✗ Installation du navigateur de test échouée : relancez npx playwright install chromium.',
      );
  }
  if (migrations.length) {
    const liste = migrations.map((m) => m.replace(/^supabase\/migrations\//, '')).join(', ');
    if (!migrer) lignes.push(`À faire (V3) : nouvelles migrations ${liste} → npm run supabase:migrer (projet Supabase lié).`);
    else
      lignes.push(
        executer(npm, ['run', 'supabase:migrer']) === 0
          ? `✓ Migrations appliquées à la base : ${liste}.`
          : `✗ npm run supabase:migrer a échoué (projet lié ? connexion ?) : migrations ${liste} à appliquer.`,
      );
  }
  return lignes;
}

function prerequis(racine, o) {
  const erreurs = [];
  const git = spawnSync('git', ['status', '--porcelain'], { cwd: racine, encoding: 'utf8' });
  if (git.status !== 0) erreurs.push('dépôt git introuvable (le retour arrière repose sur git).');
  else {
    const restes = git.stdout.split('\n').filter((l) => l.trim() && !l.slice(3).startsWith('.kit/'));
    const nonCommites = restes.filter((l) => !ZIP_RACINE.test(l.slice(3).trim()));
    if (nonCommites.length)
      erreurs.push(`modifications non commitées (${nonCommites.length}) : committez-les d’abord, pour pouvoir revenir en arrière.`);
  }
  if (existsSync(join(racine, 'tools', 'garde-fous.mjs'))) {
    const g = spawnSync(process.execPath, ['tools/garde-fous.mjs'], { cwd: racine, encoding: 'utf8' });
    if (g.status !== 0) erreurs.push('garde-fous non validés (npm run garde-fous) : à régler avant la mise à jour.');
  }
  if (erreurs.length && !o.forcer) throw new Error(`Prérequis non remplis :\n- ${erreurs.join('\n- ')}\n(--forcer pour passer outre)`);
}

export async function principal(args, racine = process.cwd(), executer = (c, a) => executerCommande(c, a, racine)) {
  const o = options(args);
  if (o.rattrapage) {
    const m = rattraper(racine, o.rattrapage);
    console.log(
      `[kit] Manifeste créé : kit ${m.version}, variante ${m.variante}, modules : ${m.modules.join(', ') || 'aucun'} (zip rangé dans ${m.zip}).`,
    );
    return 0;
  }
  const manifeste = lireManifeste(racine);
  if (!manifeste)
    throw new Error(
      'Pas de manifeste (.kit/manifeste.json) : application installée avant la v16. Lancez d’abord --rattrapage <zip de sa version>.',
    );
  const ancien = o.ancien ?? (manifeste.zip && join(racine, manifeste.zip));
  if (!ancien || !existsSync(ancien)) throw new Error('Zip de la version installée introuvable : donnez-le avec --ancien <zip>.');
  const nouveauZip = o.zip ? resolve(o.zip) : zipArrivee(racine);
  if (o.appliquer) prerequis(racine, o);

  const prettier = join(racine, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
  const reglages = { variante: manifeste.variante, modules: manifeste.modules ?? [] };
  const options_ = { prettier: existsSync(prettier) ? prettier : null };
  const avant = await preparer(ancien, reglages, options_);
  const apres = await preparer(nouveauZip, reglages, options_);
  try {
    const de = manifeste.version ?? avant.version;
    const vers = apres.version;
    if (!vers) throw new Error('Version du nouveau zip inconnue (ni kit.json ni nom « kit-socle-application-vX.zip »).');
    if (de && comparerVersions(de, VERSION_MINIMALE) < 0) throw new Error(TROP_ANCIENNE(de));
    if (de && comparerVersions(vers, de) <= 0 && !o.forcer)
      throw new Error(`Le nouveau zip (${vers}) n’est pas plus récent que le kit installé (${de}).`);
    const base = listerArbre(avant.dossier);
    const nouveau = listerArbre(apres.dossier);
    const lireLocal = (c) =>
      existsSync(join(racine, c)) && statSync(join(racine, c)).isFile() ? readFileSync(join(racine, c)) : undefined;
    const { actions, inchanges } = classer({ base, nouveau, lireLocal, garder: o.garder, prendre: o.prendre });
    const notes = [...avant.notes, ...apres.notes];
    const pkg = actions.find((a) => a.chemin === 'package.json');
    const npmInstall = Boolean(pkg?.contenu && dependancesChangent(lireLocal('package.json'), pkg.contenu));
    const playwrightAvant = versionDependance(lireLocal('package.json'), '@playwright/test');
    const playwrightApres = pkg?.contenu ? versionDependance(pkg.contenu, '@playwright/test') : playwrightAvant;
    const migrations = actions
      .filter((a) => /^supabase\/migrations\/[^/]+\.sql$/.test(a.chemin) && a.contenu && !lireLocal(a.chemin))
      .map((a) => a.chemin)
      .sort();

    if (!o.appliquer) {
      console.log(rapport({ de, vers, actions, inchanges, notes }));
      console.log('Simulation : rien n’a été écrit. Relancez avec --appliquer (et --garder / --prendre pour les arbitrages).');
      return 0;
    }

    rmSync(join(racine, DOSSIER_KIT, 'conflits'), { recursive: true, force: true });
    appliquerActions(racine, actions);
    const kit = new Set([...base.keys(), ...nouveau.keys()]);
    // Adaptations : fichiers de l'application, et fichiers du kit où des lignes de l'application ont été reportées.
    const adapter = [...fichiersApplication(racine, kit), ...actions.filter((a) => a.reporte).map((a) => a.chemin)];
    notes.push(...(await migrer(racine, apres.dossier, de ?? 'v0', vers, { fichiersApplication: adapter })));
    if (existsSync(join(racine, 'tools', 'conformite.mjs'))) {
      const c = spawnSync(process.execPath, ['tools/conformite.mjs'], { cwd: racine, encoding: 'utf8' });
      if (c.status !== 0) notes.push('documents de conformité à régénérer : npm run conformite.');
    }
    const demandes = declarerGardeFous(racine, `mise à jour du kit ${de} → ${vers}`);
    const zip = rangerZip(racine, nouveauZip);
    if (manifeste.zip && manifeste.zip !== zip) rmSync(join(racine, manifeste.zip), { force: true });
    if (resolve(nouveauZip).startsWith(resolve(racine, DOSSIER_KIT, 'arrivee')) || dirname(resolve(nouveauZip)) === resolve(racine))
      rmSync(nouveauZip, { force: true });
    const date = new Date().toISOString().slice(0, 10);
    ecrireManifeste(racine, { ...manifeste, version: vers, zip, misesAJour: [...(manifeste.misesAJour ?? []), { de, vers, le: date }] });
    const texte = rapport({ de, vers, actions, inchanges, notes, appliquee: true });
    ecrireFichier(racine, `plan/mises-a-jour/${date}-${de}-${vers}.md`, `${texte}\n`);
    console.log(texte);
    const conflits = actions.some((a) => a.type === 'conflit' || a.type === 'supprime-par-application');
    const bilan = finaliser({
      npmInstall,
      playwrightAvant,
      playwrightApres,
      migrations,
      installer: o.installer && !conflits,
      migrer: o.migrer && !conflits,
      executer,
    });
    console.log(
      [
        'Mise à jour appliquée.',
        ...bilan,
        conflits ? 'Conflits à arbitrer d’abord : installations reportées (relancez npm install ensuite).' : '',
        'Reste à faire par vous :',
        conflits ? '0. Arbitrer les fichiers listés (voir .kit/conflits/), puis supprimer .kit/conflits/.' : '',
        `1. Garde-fous changés : ${demandes} demande(s) inscrite(s) dans plan/GARDE-FOUS.md ; résumé : npm run garde-fous:resume ; validation par l'utilisateur : phrase « je valide les garde-fous CODE : Mise à jour du kit ${de} → ${vers} » dans le chat (Claude Code, claude.ai), ou demande de fusion GitHub (npm run garde-fous:github), ou npm run garde-fous:valider au terminal`,
        '2. npm run check:lot, corrections jusqu’au vert, puis commit ; en cas d’échec : corriger, ou revenir en arrière (git restore . && git clean -fd).',
      ]
        .filter(Boolean)
        .join('\n'),
    );
    return 0;
  } finally {
    rmSync(avant.dossier, { recursive: true, force: true });
    rmSync(apres.dossier, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  principal(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`[kit] ${e.message}`);
      process.exit(1);
    },
  );

export { empreinte };
