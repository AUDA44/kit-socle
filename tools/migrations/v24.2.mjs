// Adaptation v24.2 (leçon du terrain : temps des tests). Les .test.ts tournent désormais sous node, les .test.tsx sous
// jsdom (vite.config.ts). Les fichiers de test propres à l'application qui touchent au DOM reçoivent l'annotation
// `// @vitest-environment jsdom`, par un repérage prudent qui ne lance rien : au pire un fichier reste sous jsdom sans
// en avoir besoin (aussi lent qu'avant, jamais en échec). `npm run tests:environnement -- --affiner` retire ensuite les
// annotations prudentes inutiles. Les tests fournis par le kit arrivent déjà annotés.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function migrer({ racine, journal, fichiersApplication = [] }) {
  const { annoter, raisonDom } = await import(new URL('../environnement-tests.mjs', import.meta.url).href);
  const declare = /@vitest-environment\s+\w+/;
  const annotes = [];
  for (const chemin of fichiersApplication) {
    if (!/^src\/.+\.test\.ts$/.test(chemin)) continue;
    const fichier = join(racine, chemin);
    if (!existsSync(fichier)) continue;
    const source = readFileSync(fichier, 'utf8');
    if (declare.test(source.split('\n').slice(0, 5).join('\n'))) continue;
    if (raisonDom(racine, fichier) === null) continue;
    writeFileSync(fichier, annoter(source, true));
    annotes.push(chemin);
  }
  journal(
    annotes.length
      ? `${annotes.length} fichier(s) de test de l'application gardé(s) sous jsdom par prudence (${annotes.slice(0, 5).join(', ')}${annotes.length > 5 ? '…' : ''}) : npm run tests:environnement -- --affiner pour passer sous node ceux qui le peuvent.`
      : 'Tests .test.ts sous node : aucun fichier de test de l’application n’a besoin du navigateur simulé.',
  );
}
