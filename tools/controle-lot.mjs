// Contrôle de fin de lot (v24.7) : `npm run check:lot`.
// - Lance tous les contrôles du lot, dans l'ordre, et s'arrête au premier échec.
// - Ne refait pas ce qui vient d'être prouvé : si le MÊME code (fichiers, dépendances installées, version de Node) a déjà
//   passé le contrôle entier sur ce poste depuis moins de 24 h, seuls les contrôles de quelques secondes sont relancés.
//   Exemple : le Relecteur reprend le résultat du Constructeur au lieu de le refaire.
// - Un contrôle rouge, quel qu'il soit, efface la preuve : le suivant est entier.
// - `-- --forcer` : contrôle entier dans tous les cas (déploiement, doute, relecture quand GitHub ne contrôle pas).
// - Sur GitHub (CI) : toujours entier ; les captures passent en premier, car elles ne se jugent que là et échouent le plus.
// Limite assumée : la note est un fichier local (node_modules/.cache/kit-socle/, interdit d'écriture à l'agent par
// tools/garde-claude.mjs) ; un script pourrait l'imiter. Le déploiement et GitHub ne la lisent donc jamais.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { estPrincipal } from './principal.mjs';
import { arbreDeTravail, NOTE_LOT } from './verification-tache.mjs';

export const DUREE_NOTE_MS = 24 * 60 * 60 * 1000;
const RAPPORT = join('reports', 'qualite.json');

/**
 * Seuls fichiers qui peuvent changer sans refaire le contrôle : écrits par la relecture ou régénérés par le contrôle
 * lui-même. plan/PROGRESS.md n'y est PAS : les tests du lot le lisent (tests/e2e/lot/routes.ts).
 */
export const SANS_EFFET = [
  /^plan\/JOURNAL\.md$/,
  /^plan\/LECONS\.md$/,
  /^plan\/AUTORISATIONS\.md$/,
  /^plan\/relectures\//,
  /^docs\/conformite\/FICHE-RSE\.md$/,
];

/** Contrôles entiers, dans l'ordre. */
export const ETAPES_LOT = [
  'node tools/verification-tache.mjs --complet --couverture',
  'npm run audit',
  'npm run budget',
  'npm run e2e:lot',
  'node tools/controles-lot.mjs --lot',
  'node tools/conformite.mjs --verifier --fiche-rse',
  'node tools/rapport-qualite.mjs',
];
/** GitHub : construire et comparer les captures d'abord (≈ 2 min) ; elles ne sont pas refaites ensuite. */
export const ETAPES_CI = [
  'npm run build',
  'npm run e2e:lot -- --grep Capture',
  ...ETAPES_LOT.map((e) => (e === 'npm run e2e:lot' ? 'npm run e2e:lot -- --grep-invert Capture' : e)),
];
/** Même code déjà vert : ce qui peut encore bouger (textes, garde-fous, failles publiées), en moins d'une minute. */
export const ETAPES_REPRISE = [
  'npm run garde-fous',
  'npm run format:verifier',
  'npm run secrets',
  'npm run tracabilite',
  'npm run skills:verifier',
  'npm run audit',
  'node tools/conformite.mjs --verifier',
];

/** Réglages hors git que lisent la construction et les tests : fichiers .env*, navigateur retenu, variables d'environnement. */
function reglagesDuPoste(racine) {
  const fichiers = [...readdirSync(racine).filter((f) => /^\.env/.test(f)), join('node_modules', '.cache', 'kit-socle', 'navigateur.txt')];
  const contenus = fichiers.sort().map((f) => [f, existsSync(join(racine, f)) ? sha(readFileSync(join(racine, f))) : null]);
  const variables = Object.entries(process.env)
    .filter(([nom]) => /^(VITE|PW|KIT|PLAYWRIGHT)_/.test(nom))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([contenus, variables]);
}
const sha = (contenu) => createHash('sha256').update(contenu).digest('hex');

/** Empreinte de ce que le contrôle a produit et que l'utilisateur recevra : fichier livré et rapport qualité. null s'il en manque un. */
export function empreinteProduits(racine = process.cwd()) {
  try {
    const { appFile } = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8'));
    return sha(['dist/' + (appFile ?? 'Application.html'), RAPPORT].map((f) => sha(readFileSync(join(racine, f)))).join(' '));
  } catch {
    return null;
  }
}

/** Empreinte de ce qui est contrôlé : fichiers du projet (sauf SANS_EFFET), dépendances installées, réglages du poste, Node, système. */
export function empreinteLot(racine = process.cwd()) {
  const arbre = arbreDeTravail(racine);
  const installees = join(racine, 'node_modules', '.package-lock.json');
  if (!arbre || !existsSync(installees)) return null;
  const h = createHash('sha256');
  try {
    const lignes = execFileSync('git', ['ls-tree', '-r', '-z', arbre], { cwd: racine, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    for (const ligne of lignes.split('\0').filter(Boolean)) {
      const chemin = ligne.slice(ligne.indexOf('\t') + 1);
      if (!SANS_EFFET.some((r) => r.test(chemin))) h.update(`${ligne}\0`);
    }
  } catch {
    return null;
  }
  h.update(readFileSync(installees));
  h.update(reglagesDuPoste(racine));
  h.update(`${process.version} ${process.platform} ${process.arch}`);
  return h.digest('hex');
}

/** Décision (fonction pure) : { reprise, raison }. */
export function deciderLot({ note, empreinte, maintenant = Date.now(), ci = false, forcer = false, produits }) {
  if (ci) return { reprise: false, raison: 'GitHub : contrôle entier' };
  if (forcer) return { reprise: false, raison: 'contrôle entier demandé (--forcer)' };
  if (!empreinte) return { reprise: false, raison: 'état du code illisible' };
  if (!note?.empreinte) return { reprise: false, raison: 'aucun contrôle de lot réussi sur ce poste' };
  if (note.empreinte !== empreinte) return { reprise: false, raison: 'le code a changé depuis le dernier contrôle de lot réussi' };
  const age = maintenant - Date.parse(note.date);
  if (!(age >= 0 && age < DUREE_NOTE_MS)) return { reprise: false, raison: 'dernier contrôle de lot trop ancien (plus de 24 h)' };
  if (!produits || note.produits !== produits)
    return { reprise: false, raison: 'fichier livré ou rapport qualité absent, ou modifié depuis le contrôle' };
  return { reprise: true, raison: `même code déjà contrôlé en entier le ${note.date}` };
}

function lireNote(racine) {
  try {
    return JSON.parse(readFileSync(join(racine, NOTE_LOT), 'utf8'));
  } catch {
    return null;
  }
}

/** Les commandes sont des constantes de ce fichier : aucun texte extérieur ne passe par le shell. */
const lancerCommande = (racine, commande, env = {}) =>
  spawnSync(commande, { cwd: racine, stdio: 'inherit', shell: true, env: { ...process.env, ...env } }).status ?? 1;

export function principal({
  racine = process.cwd(),
  args = [],
  ci = Boolean(process.env.CI),
  lancer = lancerCommande,
  journal = console.log,
  mesurer = empreinteLot,
} = {}) {
  const inconnues = args.filter((a) => a !== '--forcer');
  if (inconnues.length) {
    console.error(`[check:lot] Option inconnue : ${inconnues.join(' ')}. Option : --forcer.`);
    return 2;
  }
  // Relevée AVANT les contrôles : un fichier modifié pendant le contrôle ne passe pas pour vérifié.
  const empreinte = mesurer(racine);
  const { reprise, raison } = deciderLot({
    note: lireNote(racine),
    empreinte,
    ci,
    forcer: args.includes('--forcer'),
    produits: empreinteProduits(racine),
  });
  // Preuve retirée avant un contrôle entier : interrompu ou rouge, il ne laisse aucun ancien vert derrière lui.
  const chemin = join(racine, NOTE_LOT);
  if (!reprise) rmSync(chemin, { force: true });
  journal(`[check:lot] ${reprise ? 'Résultat REPRIS' : 'Contrôle ENTIER'} : ${raison}.`);
  // Contrôle demandé en entier (déploiement, doute, Actions coupé) : accueil dans chaque thème aussi (tests/e2e/lot/themes.ts).
  const env = args.includes('--forcer') ? { KIT_TOUS_THEMES: '1' } : {};
  for (const etape of reprise ? ETAPES_REPRISE : ci ? ETAPES_CI : ETAPES_LOT) {
    const code = lancer(racine, etape, env);
    if (code !== 0) {
      rmSync(chemin, { force: true });
      console.error(`[check:lot] ROUGE : « ${etape} » en échec.`);
      return code;
    }
  }
  const produits = empreinteProduits(racine);
  if (!reprise && empreinte && produits) {
    mkdirSync(dirname(chemin), { recursive: true });
    writeFileSync(chemin, `${JSON.stringify({ empreinte, produits, date: new Date().toISOString() }, null, 2)}\n`);
  }
  journal(`[check:lot] VERT${reprise ? ' (résultat repris ; contrôle entier : npm run check:lot -- --forcer)' : ''}.`);
  return 0;
}

if (estPrincipal(import.meta.url)) process.exit(principal({ args: process.argv.slice(2) }));
