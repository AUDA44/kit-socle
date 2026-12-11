// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { etapesProuvees, noterEtapes } from './etapes.mjs';

const git = (d, ...a) => execFileSync('git', a, { cwd: d, stdio: 'ignore' });

describe('preuve des étapes du contrôle complet', () => {
  it('valable pour le code exact, perdue dès qu’un fichier change ou apparaît', () => {
    const d = mkdtempSync(join(tmpdir(), 'etapes-'));
    git(d, 'init', '-q');
    git(d, 'config', 'user.email', 't@t');
    git(d, 'config', 'user.name', 't');
    writeFileSync(join(d, 'a.ts'), 'export const a = 1;\n');
    writeFileSync(join(d, '.gitignore'), 'reports/\n');
    git(d, 'add', '-A');
    git(d, 'commit', '-qm', 'init');
    noterEtapes(d, ['secrets', 'lint']);
    expect([...etapesProuvees(d)]).toEqual(['secrets', 'lint']);
    writeFileSync(join(d, 'b.ts'), 'export const b = 2;\n');
    expect(etapesProuvees(d).size).toBe(0);
    noterEtapes(d, ['secrets']);
    expect(etapesProuvees(d).has('secrets')).toBe(true);
    writeFileSync(join(d, 'a.ts'), 'export const a = 2;\n');
    expect(etapesProuvees(d).size).toBe(0);
  });
});
