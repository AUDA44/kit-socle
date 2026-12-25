#!/usr/bin/env node
// Environnement des tests unitaires (v24.2). Les .test.ts tournent sous node (rapide), les .test.tsx sous le navigateur
// simulé jsdom (vite.config.ts, projets « logique » et « ecrans »). Un .test.ts qui touche au DOM doit déclarer
// `// @vitest-environment jsdom` en tête. Cet outil repère ces fichiers et ajoute l'annotation.
//
// Deux repérages :
// - à l'essai (par défaut) : les .test.ts sont lancés sous node ; ceux qui échouent faute d'API du navigateur
//   (« document is not defined »…) sont annotés puis relancés pour confirmer. Précis : à lancer quand un test échoue
//   ainsi, et après la mise à jour v24.2.
// - prudent, sans rien lancer (`--prudent`, utilisé par la mise à jour v24.2) : le fichier de test, ou un fichier de
//   l'application qu'il importe (en cascade, chemins relatifs et alias @core, @modules, @), cite une API du navigateur,
//   importe un composant .tsx ou une bibliothèque d'écran. Au pire, un fichier reste sous jsdom sans en avoir besoin
//   (aussi lent qu'avant, jamais faux) ; ces fichiers portent une seconde ligne MARQUE_PRUDENT.
// `--affiner` retire l'annotation prudente des fichiers qui passent sous node (gain de temps), en la gardant ailleurs.
//
// Usage : npm run tests:environnement [-- --prudent | --affiner]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { testsDeDuree } from './tests-de-duree.mjs';
import { estPrincipal } from './principal.mjs';

export const ANNOTATION = '// @vitest-environment jsdom';
export const MARQUE_PRUDENT = '// (repérage prudent de la mise à jour v24.2 : npm run tests:environnement -- --affiner)';
const DECLARE = /@vitest-environment\s+\w+/;
const API_NAVIGATEUR =
  /\b(?:document|window|localStorage|sessionStorage|navigator|location|matchMedia|getComputedStyle|requestAnimationFrame|cancelAnimationFrame|HTMLElement|HTMLInputElement|Element|Node|DOMParser|DOMRect|MutationObserver|IntersectionObserver|CustomEvent|KeyboardEvent|MouseEvent|FileReader|Blob|File|URL\.createObjectURL|indexedDB)\b/;
const BIBLIOTHEQUE_ECRAN = /from\s+['"](?:@testing-library\/[^'"]+|react-dom(?:\/[^'"]*)?)['"]/;
const IMPORTS = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const PROFONDEUR_MAX = 6;

function fichiers(dossier, motif, acc = []) {
  if (!existsSync(dossier)) return acc;
  for (const nom of readdirSync(dossier)) {
    if (nom === 'node_modules' || nom.startsWith('.')) continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) fichiers(chemin, motif, acc);
    else if (motif.test(nom)) acc.push(chemin);
  }
  return acc;
}

/** Retire commentaires et chaînes simples, pour ne pas repérer « window » dans un texte ou une remarque. */
function code(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
}

/** Fichier source désigné par un import, ou null (paquet externe, fichier absent). */
export function resoudre(racine, depuis, specifiant) {
  let base;
  if (specifiant.startsWith('.')) base = resolve(dirname(depuis), specifiant);
  else if (specifiant.startsWith('@core/')) base = join(racine, 'src', 'core', specifiant.slice(6));
  else if (specifiant.startsWith('@modules/')) base = join(racine, 'src', 'modules', specifiant.slice(9));
  else if (specifiant.startsWith('@/')) base = join(racine, 'src', specifiant.slice(2));
  else if (specifiant === '@core') base = join(racine, 'src', 'core');
  else return null;
  for (const essai of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(essai) && statSync(essai).isFile()) return essai;
  }
  return null;
}

/** Raison pour laquelle ce fichier de test a besoin de jsdom, ou null. */
export function raisonDom(racine, fichierTest) {
  const vus = new Set();
  const pile = [{ fichier: fichierTest, profondeur: 0 }];
  while (pile.length) {
    const { fichier, profondeur } = pile.pop();
    if (vus.has(fichier)) continue;
    vus.add(fichier);
    const brut = readFileSync(fichier, 'utf8');
    const nom = relative(racine, fichier).replaceAll('\\', '/');
    if (fichier !== fichierTest && fichier.endsWith('.tsx')) return `importe ${nom}`;
    if (BIBLIOTHEQUE_ECRAN.test(brut)) return `${nom} utilise une bibliothèque d'écran`;
    const nettoye = code(brut);
    const api = nettoye.match(API_NAVIGATEUR);
    if (api) return `${nom} utilise ${api[0]}`;
    if (profondeur >= PROFONDEUR_MAX) continue;
    for (const m of brut.matchAll(IMPORTS)) {
      const cible = resoudre(racine, fichier, m[1] ?? m[2]);
      if (cible && !vus.has(cible)) pile.push({ fichier: cible, profondeur: profondeur + 1 });
    }
  }
  return null;
}

const enTete = (source) => source.split('\n').slice(0, 5).join('\n');

/** Ajoute l'annotation en tête, sans toucher au reste du fichier ni à ses fins de ligne (`prudent` : marque de la mise à jour). */
export function annoter(source, prudent = false) {
  if (DECLARE.test(enTete(source))) return source;
  const fin = source.includes('\r\n') ? '\r\n' : '\n';
  return `${ANNOTATION}${fin}${prudent ? `${MARQUE_PRUDENT}${fin}` : ''}${source}`;
}

const PRUDENTE = new RegExp(
  `^${ANNOTATION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\r?\n${MARQUE_PRUDENT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\r?\n`,
);

/** Annotation posée par prudence (mise à jour v24.2), fins de ligne Windows comprises. */
export const estPrudente = (source) => PRUDENTE.test(source);

/** Retire l'annotation prudente (et sa marque) posée par `annoter(…, true)`. */
export function retirerPrudente(source) {
  return source.replace(PRUDENTE, '');
}

const testsLogiques = (racine) =>
  fichiers(join(racine, 'src'), /\.test\.ts$/).filter((f) => !DECLARE.test(enTete(readFileSync(f, 'utf8'))));

/** Repérage prudent, sans rien lancer : [{ fichier, raison }]. */
export function aAnnoter(racine) {
  return testsLogiques(racine)
    .map((f) => ({ fichier: f, raison: raisonDom(racine, f) }))
    .filter((r) => r.raison !== null);
}

/** Annote les fichiers du repérage prudent (mise à jour v24.2) ; rend la liste traitée. */
export function annoterPrudent(racine) {
  const liste = aAnnoter(racine);
  for (const { fichier } of liste) writeFileSync(fichier, annoter(readFileSync(fichier, 'utf8'), true));
  return liste;
}

const ERREUR_DOM =
  /(?:\b(\w+) is not defined)|(?:Cannot read propert(?:y|ies) of undefined \(reading '(?:matchMedia|addEventListener|localStorage|location|documentElement)'\))/;
const GLOBALES_NAVIGATEUR = new Set(
  'document window localStorage sessionStorage navigator location matchMedia getComputedStyle requestAnimationFrame cancelAnimationFrame HTMLElement HTMLInputElement Element Node DOMParser DOMRect MutationObserver IntersectionObserver ResizeObserver CustomEvent KeyboardEvent MouseEvent FileReader indexedDB self'.split(
    ' ',
  ),
);

/** Projets lancés sous node : les tests de durée ont le leur (v24.8), absent si l'application n'en a pas. */
function projetsSousNode(racine) {
  return testsDeDuree(racine).some((f) => f.endsWith('.ts')) ? ['logique', 'durees-logique'] : ['logique'];
}

/** Lance des fichiers de test sous node (projets « logique » et « durees-logique ») ; rend les fichiers en échec faute d'API du navigateur. */
export function echecsSousNode(racine, liste, { tous = false } = {}) {
  if (!liste.length) return [];
  const dossier = mkdtempSync(join(tmpdir(), 'env-tests-'));
  const sortie = join(dossier, 'resultats.json');
  try {
    const vitest = join(racine, 'node_modules', 'vitest', 'vitest.mjs');
    spawnSync(
      process.execPath,
      [
        vitest,
        'run',
        ...projetsSousNode(racine).flatMap((p) => ['--project', p]),
        '--reporter=json',
        `--outputFile=${sortie}`,
        ...liste.map((f) => relative(racine, f).replaceAll('\\', '/')),
      ],
      { cwd: racine, stdio: 'ignore', env: { ...process.env, KIT_COUVERTURE: '0' } },
    );
    if (!existsSync(sortie)) throw new Error('Vitest n’a produit aucun résultat (configuration ?).');
    const { testResults = [] } = JSON.parse(readFileSync(sortie, 'utf8'));
    // Un fichier demandé et absent des résultats n'a pas été lancé : ne rien conclure.
    const lances = new Set(testResults.map((r) => resolve(racine, r.name)));
    const absents = liste.map((f) => resolve(racine, f)).filter((f) => !lances.has(f));
    if (absents.length) throw new Error(`Tests non lancés par Vitest : ${absents.map((f) => relative(racine, f)).join(', ')}.`);
    return testResults
      .filter((r) => r.status === 'failed')
      .filter((r) => {
        if (tous) return true;
        const messages = [r.message ?? '', ...(r.assertionResults ?? []).flatMap((a) => a.failureMessages ?? [])].join('\n');
        const m = messages.match(ERREUR_DOM);
        return m !== null && (m[1] === undefined || GLOBALES_NAVIGATEUR.has(m[1]));
      })
      .map((r) => resolve(racine, r.name));
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Repérage à l'essai : annote les .test.ts qui échouent sous node faute d'API du navigateur, puis les relance. */
export function annoterAlEssai(racine) {
  const annotes = echecsSousNode(racine, testsLogiques(racine));
  for (const f of annotes) writeFileSync(f, annoter(readFileSync(f, 'utf8')));
  return annotes;
}

/**
 * Retire les annotations prudentes inutiles (fichiers qui passent sous node) ; rend [retirées, gardées]. Un fichier qui
 * échoue sous node, pour quelque raison que ce soit, garde son annotation (définitive) ; en cas d'incident, tout est remis.
 */
export function affiner(racine) {
  const prudents = fichiers(join(racine, 'src'), /\.test\.ts$/).filter((f) => estPrudente(readFileSync(f, 'utf8')));
  const sources = new Map(prudents.map((f) => [f, readFileSync(f, 'utf8')]));
  let echecs;
  try {
    for (const [f, s] of sources) writeFileSync(f, retirerPrudente(s));
    echecs = new Set(echecsSousNode(racine, prudents, { tous: true }));
  } catch (erreur) {
    for (const [f, s] of sources) writeFileSync(f, s);
    throw erreur;
  }
  const gardes = prudents.filter((f) => echecs.has(f));
  for (const f of gardes) writeFileSync(f, annoter(retirerPrudente(sources.get(f))));
  return [prudents.filter((f) => !echecs.has(f)), gardes];
}

if (estPrincipal(import.meta.url, process.argv[1])) {
  const racine = process.cwd();
  const nom = (f) => relative(racine, f).replaceAll('\\', '/');
  if (process.argv.includes('--prudent')) {
    const liste = annoterPrudent(racine);
    for (const { fichier, raison } of liste) console.log(`[tests:environnement] ${nom(fichier)} : jsdom (${raison})`);
    console.log(`[tests:environnement] ${liste.length} fichier(s) annoté(s) par prudence.`);
  } else if (process.argv.includes('--affiner')) {
    const [retirees, gardees] = affiner(racine);
    for (const f of gardees) console.log(`[tests:environnement] ${nom(f)} : jsdom nécessaire, gardé`);
    console.log(`[tests:environnement] ${retirees.length} fichier(s) passé(s) sous node, ${gardees.length} gardé(s) sous jsdom.`);
  } else {
    const annotes = annoterAlEssai(racine);
    for (const f of annotes) console.log(`[tests:environnement] ${nom(f)} : jsdom (échoue sous node faute d'API du navigateur)`);
    const restants = echecsSousNode(racine, annotes.length ? testsLogiques(racine) : []);
    if (restants.length) {
      console.error(`[tests:environnement] Toujours en échec sous node : ${restants.map(nom).join(', ')}`);
      process.exit(1);
    }
    console.log(`[tests:environnement] ${annotes.length} fichier(s) annoté(s) « ${ANNOTATION} ».`);
  }
}
