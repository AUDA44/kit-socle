// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANNOTATION, MARQUE_PRUDENT, aAnnoter, annoter, estPrudente, raisonDom, retirerPrudente } from './environnement-tests.mjs';

function projet(fichiers) {
  const racine = mkdtempSync(join(tmpdir(), 'env-tests-'));
  for (const [chemin, contenu] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(racine, chemin)), { recursive: true });
    writeFileSync(join(racine, chemin), contenu);
  }
  return racine;
}

describe('environnement des tests (v24.2)', () => {
  it('repérage prudent : API du navigateur dans le test ou ses imports, composant .tsx, bibliothèque d’écran', () => {
    const r = projet({
      'src/a/pur.ts': "export const f = (x: number) => x + 1; // window dans un commentaire\nconst t = 'document';\n",
      'src/a/pur.test.ts': "import { f } from './pur';\n",
      'src/a/stock.ts': "import { g } from '@core/b';\nexport const h = () => g();\n",
      'src/core/b.ts': 'export const g = () => sessionStorage.length;\n',
      'src/a/stock.test.ts': "import { h } from './stock';\n",
      'src/a/vue.tsx': 'export const V = () => null;\n',
      'src/a/vue.test.ts': "import { V } from './vue';\n",
      'src/a/ecran.test.ts': "import { render } from '@testing-library/react';\n",
      'src/a/note.test.ts': '// @vitest-environment jsdom\nwindow;\n',
    });
    expect(raisonDom(r, join(r, 'src/a/pur.test.ts'))).toBeNull();
    expect(raisonDom(r, join(r, 'src/a/stock.test.ts'))).toBe('src/core/b.ts utilise sessionStorage');
    expect(raisonDom(r, join(r, 'src/a/vue.test.ts'))).toBe('importe src/a/vue.tsx');
    expect(raisonDom(r, join(r, 'src/a/ecran.test.ts'))).toMatch(/bibliothèque d'écran/);
    expect(
      aAnnoter(r)
        .map((x) => x.fichier.slice(r.length + 1).replaceAll('\\', '/'))
        .sort(),
    ).toEqual(['src/a/ecran.test.ts', 'src/a/stock.test.ts', 'src/a/vue.test.ts']);
  });

  it('annotation en tête, idempotente ; la marque prudente se retire sans toucher au reste', () => {
    const source = "import { x } from './x';\n";
    expect(annoter(source)).toBe(`${ANNOTATION}\n${source}`);
    expect(annoter(annoter(source))).toBe(annoter(source));
    const prudente = annoter(source, true);
    expect(prudente).toBe(`${ANNOTATION}\n${MARQUE_PRUDENT}\n${source}`);
    expect(retirerPrudente(prudente)).toBe(source);
    expect(retirerPrudente(annoter(source))).toBe(annoter(source));
    // Fins de ligne Windows (core.autocrlf) : gardées, et la marque prudente reste reconnue.
    const windows = "import { x } from './x';\r\n";
    const annote = annoter(windows, true);
    expect(annote).toBe(`${ANNOTATION}\r\n${MARQUE_PRUDENT}\r\n${windows}`);
    expect(estPrudente(annote)).toBe(true);
    expect(retirerPrudente(annote)).toBe(windows);
  });
});
