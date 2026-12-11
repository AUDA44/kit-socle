// Crée le squelette conforme d’un module (socle précodé) : npm run nouveau-module -- <id> "<Nom affiché>" [PREFIXE]
// Exemple : npm run nouveau-module -- contrats "Contrats" CTR
// Mode maquette (cadrage express) : ajouter --maquette "<champs>" [--vues "<vues>"] (voir tools/maquette-module.mjs) :
// liste filtrable, fiche, formulaire de création, vues (Kanban, calendrier, indicateurs, export Excel, avis) et données
// de démonstration liées entre modules, prêts à montrer.
// Le squelette compile, respecte les frontières et suit les contrats du socle (docs/socle/SOCLE-PRECODE.md) :
// collection déclarée (fichier JSON du projet), route, entrée de menu, droits, recherche globale, événement.
// L'agent le complète ensuite selon la tâche Fxx.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fichiersMaquette, lireChamps, lireVues } from './maquette-module.mjs';
import { nomPris } from './noms-modules.mjs';

const args = process.argv.slice(2);
const iMaquette = args.indexOf('--maquette');
const specMaquette = iMaquette >= 0 ? (args.splice(iMaquette, 2)[1] ?? '') : null;
const iVues = args.indexOf('--vues');
const specVues = iVues >= 0 ? (args.splice(iVues, 2)[1] ?? '') : null;
const [id, nomArg, prefixeArg] = args;
let champs = null;
let vues = null;
const contexte = { base: new Date().toISOString().slice(0, 10), refs: {} };
if (specVues !== null && specMaquette === null) {
  console.error('[nouveau-module] --vues ne s’utilise qu’avec --maquette.');
  process.exit(1);
}
if (specMaquette !== null) {
  try {
    champs = lireChamps(specMaquette);
    vues = lireVues(specVues, champs);
    // Champs ref(module) : préfixe et nombre d'exemples du module lié (créé avant, en maquette).
    for (const c of champs.filter((x) => x.type === 'ref')) {
      const schema = join('src', 'modules', c.module, 'data', 'schema.ts');
      if (!existsSync(schema)) throw new Error(`Champ « ${c.nom} » : le module « ${c.module} » est absent (créez-le d’abord en maquette).`);
      const texte = readFileSync(schema, 'utf8');
      const prefixe = /regex\(\/\^([A-Z0-9]+)-\\d/.exec(texte)?.[1];
      const nombre = prefixe ? (texte.match(new RegExp(`^\\s*(?:"id"|id): ['"]${prefixe}-\\d+`, 'gm')) ?? []).length : 0;
      if (!prefixe || !nombre)
        throw new Error(`Champ « ${c.nom} » : le module « ${c.module} » n’est pas une maquette (préfixe ou exemples introuvables).`);
      contexte.refs[c.module] = { prefixe, nombre };
    }
  } catch (e) {
    console.error(`[nouveau-module] ${e.message}`);
    process.exit(1);
  }
}
if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) {
  console.error('Usage : npm run nouveau-module -- <id-en-minuscules> "<Nom affiché>" [PREFIXE]');
  process.exit(1);
}
if (!existsSync('src/core/registry')) {
  console.error(
    'Le registre du socle (src/core/registry) est absent : appliquez une variante (node tools/appliquer-variante.mjs v1|v2|v3).',
  );
  process.exit(1);
}
const pris = nomPris(id);
if (pris) {
  console.error(`Le nom « ${id} » est réservé ou déjà utilisé par une collection (${pris.join(', ')}) : choisissez-en un autre.`);
  process.exit(1);
}
const dossier = join('src', 'modules', id);
if (existsSync(dossier)) {
  console.error(`Le module ${dossier} existe déjà.`);
  process.exit(1);
}

const nom = nomArg ?? id.charAt(0).toUpperCase() + id.slice(1);
const nomTs = nom.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const prefixe = (prefixeArg ?? id.slice(0, 3)).toUpperCase();
/** Section du menu du nouveau module : la première section métier de src/parametres.ts (ni « Accueil » ni « Données »). */
const sectionMetier = (() => {
  const texte = existsSync('src/parametres.ts') ? readFileSync('src/parametres.ts', 'utf8') : '';
  const liste = /export const SECTIONS_MENU = \[([^\]]*)\]/.exec(texte)?.[1] ?? '';
  const sections = [...liste.matchAll(/'([^']+)'|"([^"]+)"/g)].map((m) => m[1] ?? m[2]);
  return (sections.find((x) => x !== 'Accueil' && x !== 'Données') ?? 'Métier').replace(/'/g, "\\'");
})();
const camel = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const Pascal = camel.charAt(0).toUpperCase() + camel.slice(1);
const CONSTANTE = id.replace(/-/g, '_').toUpperCase();
const varModule = `MODULE_${CONSTANTE}`;

const fichiers = champs
  ? fichiersMaquette({ id, nom, prefixe, camel, Pascal, CONSTANTE, varModule, champs, vues, contexte, section: sectionMetier })
  : {
      'index.ts': `// Porte d'entrée unique du module « ${nom} » : seuls ces exports sont visibles des autres modules.
export { ${varModule} } from './module';
export type { ${Pascal}Element } from './domain/types';
`,
      'module.ts': `import { createElement } from 'react';
import type { ModuleDefinition } from '@core/registry';
import { COLLECTION_${CONSTANTE} } from './data/schema';
import { libelle } from './domain/regles';
import { Page${Pascal} } from './ui/Page${Pascal}';

export const ${varModule}: ModuleDefinition = {
  id: '${id}',
  nom: '${nomTs}',
  routes: [{ nom: '${id}', chemin: '/${id}', droit: '${id}.lire', ecran: () => createElement(Page${Pascal}) }],
  menu: [{ id: '${id}', section: '${sectionMetier}', libelle: '${nomTs}', chemin: '/${id}', icone: 'dossier', ordre: 50 }],
  droits: [
    { id: '${id}.lire', libelle: 'Consulter', roles: ['admin', 'gestionnaire', 'contributeur', 'lecteur'] },
    { id: '${id}.modifier', libelle: 'Modifier', roles: ['admin', 'gestionnaire', 'contributeur'] },
  ],
  collections: [COLLECTION_${CONSTANTE}],
  // Objets proposés par la recherche globale (Ctrl+K).
  recherche: (etat) =>
    etat.records('${id}').map((element) => ({
      id: \`${id}:\${element.id}\`,
      titre: libelle(element.id, element.titre),
      texte: element.titre,
      categorie: '${nomTs}',
      chemin: '/${id}',
    })),
};
`,
      'events.ts': `// Événements publiés par le module « ${nom} » (format 'module/evenement').
declare module '@core/events/bus' {
  interface EventMap {
    '${id}/cree': { id: string; par: string };
  }
}
export {};
`,
      'domain/types.ts': `/** Objet géré par le module « ${nom} ». */
export interface ${Pascal}Element {
  id: string;
  titre: string;
  creeLe: string;
}
`,
      'data/schema.ts': `import { z } from 'zod';
import { definirCollection } from '@core/domain/collections';
import { conforme, texte } from '@core/domain/schemas';
import type { ${Pascal}Element } from '../domain/types';

declare module '@core/domain/types' {
  interface RecordsParCollection {
    '${id}': ${Pascal}Element;
  }
}

export const ${camel}ElementSchema = conforme<${Pascal}Element>()(
  z
    .object({
      id: z.string().regex(/^${prefixe}-\\d{3,}$/),
      titre: texte,
      creeLe: z.string(),
    })
    .passthrough(),
);

export const COLLECTION_${CONSTANTE} = definirCollection({
  nom: '${id}',
  fichier: '${id}.json',
  niveau: 'projet',
  cle: 'id',
  ordre: 50,
  schema: ${camel}ElementSchema,
  demo: () => [{ id: '${prefixe}-001', titre: 'Exemple', creeLe: '2026-01-05' }],
});
`,
      'domain/regles.ts': `// Règles métier du module « ${nom} » : fonctions pures uniquement (pas de React, store, stockage ni Excel).
export function libelle(id: string, titre: string): string {
  return \`\${id} · \${titre}\`;
}
`,
      'domain/regles.test.ts': `import { describe, expect, it } from 'vitest';
import { libelle } from './regles';

describe('${id} · règles', () => {
  it('compose le libellé', () => {
    expect(libelle('${prefixe}-001', 'Exemple')).toBe('${prefixe}-001 · Exemple');
  });
});
`,
      [`ui/Page${Pascal}.tsx`]: `import { Page } from '@core/app/Page';
import { recordsDe, useApp } from '@core/store';
import { Card } from '@core/ui';
import { libelle } from '../domain/regles';

export function Page${Pascal}() {
  const elements = useApp((etat) => recordsDe(etat, '${id}'));
  return (
    <Page titre="${nom.replace(/"/g, '&quot;')}" data-testid="page-${id}">
      <Card as="section" ordre={0}>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {elements.map((element) => (
            <li key={element.id}>{libelle(element.id, element.titre)}</li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
`,
      'README.md': `# Module ${nom}

| Rubrique | Contenu |
|---|---|
| Rôle | |
| Collections possédées | \`${id}\` (fichier \`${id}.json\` du projet, identifiants \`${prefixe}-001\`) |
| Événements publiés | \`${id}/cree\` |
| Événements écoutés | |
| API publique (\`index.ts\`) | \`${varModule}\`, type \`${Pascal}Element\` |
| Écrans et routes | \`/${id}\` |
`,
    };

for (const [rel, contenu] of Object.entries(fichiers)) {
  const chemin = join(dossier, rel);
  mkdirSync(join(chemin, '..'), { recursive: true });
  writeFileSync(chemin, contenu);
}

// Enregistrement dans src/modules/index.ts (tableau MODULES)
const registre = 'src/modules/index.ts';
let r = readFileSync(registre, 'utf8');
const imp = `import { ${varModule} } from './${id}';`;
if (!r.includes(imp)) {
  const lignes = r.split('\n');
  const dernierImport = lignes.reduce((n, l, i) => (l.startsWith('import ') ? i : n), -1);
  lignes.splice(dernierImport + 1, 0, imp);
  r = lignes.join('\n').replace(/(MODULES: readonly ModuleDefinition\[\] = \[)([^\]]*)(\];)/, (m, debut, contenu, fin) => {
    const elements = contenu
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean);
    if (!elements.includes(varModule)) elements.push(varModule);
    return `${debut}\n${elements.map((e) => `  ${e},`).join('\n')}\n${fin}`;
  });
  writeFileSync(registre, r);
}
// Tests du socle qui listent les droits (matrice SPEC §8) et les fichiers créés à l'initialisation : le nouveau module
// y est ajouté, pour que le contrôle reste vert ; la tâche Fxx ajuste les rôles à la SPEC.
const ajouter = (fichier, repere, lignes) => {
  if (!existsSync(fichier)) return;
  const texte = readFileSync(fichier, 'utf8');
  const i = texte.indexOf(repere);
  if (i < 0 || texte.includes(lignes.split('\n')[0].trim())) return;
  writeFileSync(fichier, texte.slice(0, i) + lignes + texte.slice(i));
};
const specDroits = 'src/core/auth/permissions.test.ts';
const debutSpec = readFileSync(specDroits, 'utf8').indexOf('const SPEC_8');
if (debutSpec >= 0) {
  const texte = readFileSync(specDroits, 'utf8');
  const fin = texte.indexOf('\n};', debutSpec);
  if (fin >= 0 && !texte.includes(`'${id}.lire'`))
    writeFileSync(
      specDroits,
      texte.slice(0, fin) +
        `\n  '${id}.lire': [R.admin, R.gestionnaire, R.contributeur, R.lecteur],\n  '${id}.modifier': [R.admin, R.gestionnaire, R.contributeur],` +
        texte.slice(fin),
    );
}
ajouter('src/core/storage/initialisation.test.ts', "  '_admin/users.json',", `  'projets/DEMO-2026/${id}.json',\n`);
// Mise au format (prettier local, sans réseau) des fichiers créés ou modifiés : le contrôle « format:verifier » reste vert.
const formater = (chemins) => {
  const prettier = 'node_modules/prettier/bin/prettier.cjs';
  const cibles = chemins.filter((c) => existsSync(c));
  if (!existsSync(prettier)) {
    console.warn(`[nouveau-module] prettier absent (npm install) : lancez « npx prettier --write ${cibles.join(' ')} ».`);
    return;
  }
  const resultat = spawnSync(process.execPath, [prettier, '--write', '--log-level', 'warn', ...cibles], { stdio: 'inherit' });
  if (resultat.status !== 0) console.warn('[nouveau-module] Mise au format incomplète : lancez « npm run format ».');
};
formater([dossier, registre, specDroits, 'src/core/storage/initialisation.test.ts']);
console.log(`[nouveau-module] ${dossier} créé et enregistré dans ${registre}. Complétez-le selon la tâche, puis npm run check:tache.`);
