// Tests qui mesurent une durée (v24.8). Lancés en même temps que d'autres, ils se disputent le processeur et dépassent leur
// limite sans que le code soit en cause : vite.config.ts les fait passer après tous les autres, un par un.
// Reconnus à leur nom (performance.test.ts, <sujet>.performance.test.tsx) ou à leur contenu : une mesure (performance.now, Date.now() - debut)
// et une limite (toBeLessThan…). Aucun test n'est retiré : le fichier entier change seulement de moment.
//   node tools/tests-de-duree.mjs    liste ces fichiers, et signale les parcours e2e qui mesurent une durée hors de « perf »
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { estPrincipal } from './principal.mjs';

const TEST = /\.test\.tsx?$/;
const NOMME = /(^|[./])performance\.test\.tsx?$/;
/** Durée calculée à la main : une horloge lue, puis soustraite. */
const MESURE = /\b(performance|Date)\s*\.\s*now\s*\(\s*\)\s*-|-\s*(performance|Date)\s*\.\s*now\s*\(/;
const LIMITE = /\.\s*toBeLess(Than|ThanOrEqual)\s*\(/;

/** Vrai si ce fichier de test compare une durée mesurée à une limite (ou s'annonce par son nom). */
export const mesureUneDuree = (chemin, contenu) =>
  NOMME.test(chemin) || ((/\bperformance\s*\.\s*now\s*\(/.test(contenu) || MESURE.test(contenu)) && LIMITE.test(contenu));

/** Fichiers sous ce dossier, chemins relatifs à la racine avec « / ». */
function lister(racine, dossier) {
  if (!existsSync(join(racine, dossier))) return [];
  return readdirSync(join(racine, dossier), { withFileTypes: true }).flatMap((e) => {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : lister(racine, chemin);
    return e.isFile() ? [chemin] : [];
  });
}

/** Tests unitaires de durée du projet, triés. */
export function testsDeDuree(racine = '.') {
  return ['src', 'server']
    .flatMap((d) => lister(racine, d))
    .filter((f) => TEST.test(f) && mesureUneDuree(f, readFileSync(join(racine, f), 'utf8')))
    .sort();
}

/** Parcours e2e ordinaires qui mesurent une durée : à déplacer dans tests/e2e/perf/ (projet « perf », lancé seul). */
export function parcoursDeDuree(racine = '.') {
  return lister(racine, 'tests/e2e')
    .filter((f) => f.endsWith('.spec.ts') && !/^tests\/e2e\/(perf|lot)\//.test(f))
    .filter((f) => {
      const contenu = readFileSync(join(racine, f), 'utf8');
      return MESURE.test(contenu) && LIMITE.test(contenu);
    })
    .sort();
}

if (estPrincipal(import.meta.url)) {
  const tests = testsDeDuree();
  console.log(`[durees] ${tests.length} fichier(s) de test qui mesurent une durée, lancés seuls après les autres.`);
  if (process.argv.includes('--liste')) for (const f of tests) console.log(`  - ${f}`);
  const parcours = parcoursDeDuree();
  if (parcours.length)
    console.warn(
      `[durees] À déplacer dans tests/e2e/perf/ (npm run perf) : une durée varie quand d'autres parcours tournent en même temps.\n${parcours.map((f) => `  - ${f}`).join('\n')}`,
    );
}
