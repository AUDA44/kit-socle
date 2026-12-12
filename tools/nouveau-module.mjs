// Crée le squelette conforme d'un module : npm run nouveau-module -- <id> "<Nom affiché>" [PREFIXE]
// Exemple : npm run nouveau-module -- contrats "Contrats" CTR
// Le squelette compile et respecte les frontières ; l'agent le complète ensuite selon la tâche Fxx.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { enregistrer } from './module-optionnel.mjs';

const [id, nomArg, prefixeArg] = process.argv.slice(2);
if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) {
  console.error('Usage : npm run nouveau-module -- <id-en-minuscules> "<Nom affiché>" [PREFIXE]');
  process.exit(1);
}
if (!existsSync('src/core/registry')) {
  console.error('Le registre du socle (src/core/registry) est absent : terminez la tâche S01 avant de créer des modules.');
  process.exit(1);
}
const dossier = join('src', 'modules', id);
if (existsSync(dossier)) {
  console.error(`Le module ${dossier} existe déjà.`);
  process.exit(1);
}

const nom = nomArg ?? id.charAt(0).toUpperCase() + id.slice(1);
const prefixe = (prefixeArg ?? id.slice(0, 3)).toUpperCase();
const camel = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const Pascal = camel.charAt(0).toUpperCase() + camel.slice(1);
const varModule = `module${Pascal}`;

const fichiers = {
  'index.ts': `// Porte d'entrée unique du module « ${nom} » : seuls ces exports sont visibles des autres modules.
export { ${varModule} } from './module';
export type { ${Pascal}Element } from './data/schema';
`,
  'module.ts': `import { lazy } from 'react';
import type { ModuleDefinition } from '@core/registry';
import { ${camel}Collection } from './data/schema';

export const ${varModule}: ModuleDefinition = {
  id: '${id}',
  nom: '${nom.replace(/'/g, "\\'")}',
  routes: [{ chemin: '/${id}', ecran: lazy(() => import('./ui/Page${Pascal}')), droit: '${id}.lire' }],
  menu: [{ section: 'Gestion', libelle: '${nom.replace(/'/g, "\\'")}', chemin: '/${id}', icone: 'dossier', ordre: 50 }],
  droits: [
    { id: '${id}.lire', libelle: 'Consulter', roles: ['admin', 'responsable', 'contributeur', 'lecteur'] },
    { id: '${id}.ecrire', libelle: 'Modifier', roles: ['admin', 'responsable', 'contributeur'] },
  ],
  collections: [${camel}Collection],
};
`,
  'events.ts': `// Événements publiés par le module « ${nom} » (format 'module/evenement').
declare module '@core/events' {
  interface EventMap {
    '${id}/cree': { id: string; par: string };
  }
}
export {};
`,
  'data/schema.ts': `import { z } from 'zod';

export const ${camel}ElementSchema = z.object({
  id: z.string().regex(/^${prefixe}-\\d{3,}$/),
  titre: z.string().min(1),
  creeLe: z.string(),
});
export type ${Pascal}Element = z.infer<typeof ${camel}ElementSchema>;

export const ${camel}Collection = {
  nom: '${id}',
  proprietaire: '${id}',
  schema: ${camel}ElementSchema,
  prefixe: '${prefixe}',
  demo: [{ id: '${prefixe}-001', titre: 'Exemple', creeLe: '2026-01-05' }] satisfies ${Pascal}Element[],
};
`,
  'domain/regles.ts': `// Règles métier du module « ${nom} » : fonctions pures uniquement (pas de React, store, stockage ni Excel).
export function libelle(id: string, titre: string): string {
  return \`\${id} · \${titre}\`;
}
`,
  'domain/regles.test.ts': `// Règles pures : tourne sous node (rapide). Un test qui touche au DOM est un .test.tsx, ou porte en tête l'annotation
// d'environnement jsdom de Vitest (npm run tests:environnement la repère et l'ajoute).
import { describe, expect, it } from 'vitest';
import { libelle } from './regles';

describe('${id} · règles', () => {
  it('compose le libellé', () => {
    expect(libelle('${prefixe}-001', 'Exemple')).toBe('${prefixe}-001 · Exemple');
  });
});
`,
  [`ui/Page${Pascal}.tsx`]: `export default function Page${Pascal}() {
  return (
    <section data-testid="page-${id}">
      <h1>${nom}</h1>
    </section>
  );
}
`,
  'README.md': `# Module ${nom}

| Rubrique | Contenu |
|---|---|
| Rôle | |
| Collections possédées | \`${id}\` (identifiants \`${prefixe}-001\`) |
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

// Enregistrement dans src/modules/index.ts (un module par ligne : même règle que les modules optionnels)
const registre = 'src/modules/index.ts';
const avant = readFileSync(registre, 'utf8');
const r = enregistrer(avant, id, varModule);
if (r !== avant) writeFileSync(registre, r);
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
formater([dossier, registre]);
console.log(`[nouveau-module] ${dossier} créé et enregistré dans ${registre}. Complétez-le selon la tâche, puis npm run check:tache.`);
