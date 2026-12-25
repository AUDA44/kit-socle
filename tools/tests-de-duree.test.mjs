import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mesureUneDuree, parcoursDeDuree, testsDeDuree } from './tests-de-duree.mjs';

const dossiers = [];
function projet(fichiers) {
  const d = mkdtempSync(join(tmpdir(), 'durees-'));
  dossiers.push(d);
  for (const [f, contenu] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(d, f)), { recursive: true });
    writeFileSync(join(d, f), contenu);
  }
  return d;
}
afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const MESURE = 'const t0 = performance.now();\nexpect(performance.now() - t0).toBeLessThan(300);';

describe('tests de durée (v24.8)', () => {
  it('reconnus à leur nom ou à leur contenu', () => {
    expect(mesureUneDuree('src/modules/a/data/performance.test.ts', '')).toBe(true);
    expect(mesureUneDuree('src/modules/a/data/cockpit.performance.test.tsx', '')).toBe(true);
    expect(mesureUneDuree('src/a.test.ts', MESURE)).toBe(true);
    expect(mesureUneDuree('src/a.test.ts', 'const t = Date.now() - debut; expect(t).toBeLessThan(9)')).toBe(true);
    expect(mesureUneDuree('src/a.test.ts', 'performance.now(); expect(x)\n  .toBeLessThanOrEqual(3)')).toBe(true);
  });
  it('un test ordinaire reste avec les autres', () => {
    expect(mesureUneDuree('src/a.test.ts', 'expect(liste.length).toBeLessThan(300)')).toBe(false);
    expect(mesureUneDuree('src/a.test.ts', 'vi.spyOn(performance, "now")')).toBe(false);
    expect(mesureUneDuree('src/contreperformance.test.ts', '')).toBe(false);
  });
  it('liste les tests de src et server, chemins avec « / », sans les autres fichiers', () => {
    const d = projet({
      'src/modules/a/x.test.ts': MESURE,
      'server/performance.test.ts': '',
      'src/modules/a/x.ts': MESURE,
      'src/modules/a/y.test.ts': '',
      'tools/z.test.ts': MESURE,
    });
    expect(testsDeDuree(d)).toEqual(['server/performance.test.ts', 'src/modules/a/x.test.ts']);
    expect(testsDeDuree(projet({ 'package.json': '{}' }))).toEqual([]);
  });
  it('parcours e2e : signalés hors de perf/ et lot/', () => {
    const mesure = 'const debut = Date.now();\nconst t = Date.now() - debut;\nexpect(t).toBeLessThan(9);';
    const d = projet({
      'tests/e2e/charge.spec.ts': mesure,
      'tests/e2e/perf/performance.perf.spec.ts': mesure,
      'tests/e2e/lot/a.lot.spec.ts': mesure,
      'tests/e2e/dates.spec.ts': 'new Date(Date.now()).toISOString(); expect(n).toBeLessThan(3)',
    });
    expect(parcoursDeDuree(d)).toEqual(['tests/e2e/charge.spec.ts']);
  });
  it('vite.config.ts : retirés des projets ordinaires, puis lancés un par un, après', () => {
    const config = readFileSync(join(import.meta.dirname, '..', 'vite.config.ts'), 'utf8');
    expect(config.match(/\.\.\.DUREES\b/g)?.length).toBeGreaterThanOrEqual(2);
    expect(config).toMatch(/maxWorkers: 1/);
    expect(config).toMatch(/groupOrder/);
  });
});
