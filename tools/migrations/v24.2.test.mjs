// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANNOTATION, MARQUE_PRUDENT } from '../environnement-tests.mjs';
import { migrer } from './v24.2.mjs';

function projet(fichiers) {
  const racine = mkdtempSync(join(tmpdir(), 'migr-v242-'));
  for (const [chemin, contenu] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(racine, chemin)), { recursive: true });
    writeFileSync(join(racine, chemin), contenu);
  }
  return racine;
}

describe('migration v24.2 : environnement des tests', () => {
  it('annote par prudence les tests de l’application qui touchent au DOM, directement ou par un import ; laisse les autres', async () => {
    const racine = projet({
      'src/modules/a/domain/calc.ts': 'export const deux = () => 2;\n',
      'src/modules/a/domain/calc.test.ts': "import { deux } from './calc';\n",
      'src/modules/a/data/stock.ts': "export const lire = () => localStorage.getItem('x'); // window\n",
      'src/modules/a/data/stock.test.ts': "import { lire } from '@modules/a/data/stock';\n",
      'src/modules/a/ui/vue.test.ts': 'document.body.innerHTML = "";\n',
      'src/modules/a/ui/deja.test.ts': '// @vitest-environment node\ndocument;\n',
      'src/core/x.test.ts': 'window;\n',
    });
    const notes = [];
    await migrer({
      racine,
      journal: (m) => notes.push(m),
      fichiersApplication: [
        'src/modules/a/domain/calc.test.ts',
        'src/modules/a/data/stock.test.ts',
        'src/modules/a/ui/vue.test.ts',
        'src/modules/a/ui/deja.test.ts',
        'src/modules/a/domain/calc.ts',
      ],
    });
    const lire = (c) => readFileSync(join(racine, c), 'utf8');
    expect(lire('src/modules/a/domain/calc.test.ts').startsWith('import')).toBe(true);
    expect(lire('src/modules/a/data/stock.test.ts').startsWith(`${ANNOTATION}\n${MARQUE_PRUDENT}\n`)).toBe(true);
    expect(lire('src/modules/a/ui/vue.test.ts').startsWith(`${ANNOTATION}\n`)).toBe(true);
    expect(lire('src/modules/a/ui/deja.test.ts').startsWith('// @vitest-environment node')).toBe(true);
    // Fichier du kit (hors fichiersApplication) : jamais touché.
    expect(lire('src/core/x.test.ts')).toBe('window;\n');
    expect(notes.join('\n')).toMatch(/2 fichier\(s\).*--affiner/);
  });
});
