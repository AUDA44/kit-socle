// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enregistrer, installer } from './module-optionnel.mjs';
import { modulesOptionnelsModifies } from './garde-fous.mjs';

const INDEX = `import { SOCLE } from '@core/app/socle';
import { construireRegistre, type ModuleDefinition, type Registre } from '@core/registry';
import { MODULE_ADMIN } from './admin';

export const MODULES: readonly ModuleDefinition[] = [MODULE_ADMIN];
`;

function projet() {
  const r = mkdtempSync(join(tmpdir(), 'module-'));
  mkdirSync(join(r, 'modules-optionnels', 'qualite', 'data'), { recursive: true });
  writeFileSync(join(r, 'modules-optionnels', 'qualite', 'index.ts'), "export { MODULE_QUALITE } from './module';\n");
  writeFileSync(join(r, 'modules-optionnels', 'qualite', 'module.ts'), 'export const MODULE_QUALITE = {};\n');
  mkdirSync(join(r, 'src', 'core', 'registry'), { recursive: true });
  mkdirSync(join(r, 'src', 'modules'), { recursive: true });
  writeFileSync(join(r, 'src', 'modules', 'index.ts'), INDEX);
  return r;
}

describe('modules optionnels', () => {
  it('enregistre le module une seule fois', () => {
    const une = enregistrer(INDEX, 'qualite', 'MODULE_QUALITE');
    expect(une).toContain("import { MODULE_QUALITE } from './qualite';");
    expect(une).toContain(
      '// prettier-ignore\nexport const MODULES: readonly ModuleDefinition[] = [\n  MODULE_ADMIN,\n  MODULE_QUALITE,\n];',
    );
    // Un second module n'ajoute que des lignes
    const deux = enregistrer(une, 'ventes', 'MODULE_VENTES');
    expect(deux.split('\n').filter((l) => !une.split('\n').includes(l))).toEqual([
      "import { MODULE_VENTES } from './ventes';",
      '  MODULE_VENTES,',
    ]);
    expect(enregistrer(une, 'qualite', 'MODULE_QUALITE')).toBe(une);
  });

  it('refuse un registre atypique avec un message clair, sans rien écrire', () => {
    expect(() => enregistrer('export const MODULES: readonly M[] = [A, // voir a, b\n];\n', 'x', 'X')).toThrow(/à la main/);
    expect(() => enregistrer('const liste = [A];\n', 'x', 'X')).toThrow(/atypique/);
  });

  it('installe, refuse une seconde installation sans --maj, garde le rapport intégré', () => {
    const r = projet();
    installer(r, 'qualite');
    expect(readFileSync(join(r, 'src', 'modules', 'qualite', 'module.ts'), 'utf8')).toContain('MODULE_QUALITE');
    expect(() => installer(r, 'qualite')).toThrow(/--maj/);
    writeFileSync(join(r, 'src', 'modules', 'qualite', 'data', 'rapport.genere.json'), '{"format":1}');
    installer(r, 'qualite', { maj: true });
    expect(readFileSync(join(r, 'src', 'modules', 'qualite', 'data', 'rapport.genere.json'), 'utf8')).toBe('{"format":1}');
    expect(() => installer(r, 'inconnu')).toThrow(/inconnu/);
  });

  it('refuse sans socle', () => {
    const r = projet();
    const sansSocle = mkdtempSync(join(tmpdir(), 'module-'));
    mkdirSync(join(sansSocle, 'modules-optionnels', 'qualite'), { recursive: true });
    expect(() => installer(sansSocle, 'qualite')).toThrow(/Socle absent/);
    expect(r).toBeTruthy();
  });

  it('les garde-fous signalent une copie installée modifiée, pas le rapport intégré', () => {
    const r = projet();
    installer(r, 'qualite');
    writeFileSync(join(r, 'src', 'modules', 'qualite', 'data', 'rapport.genere.json'), '{}');
    expect(modulesOptionnelsModifies(r)).toEqual([]);
    writeFileSync(join(r, 'src', 'modules', 'qualite', 'module.ts'), 'export const MODULE_QUALITE = { cache: true };\n');
    expect(modulesOptionnelsModifies(r)[0]).toMatch(/module\.ts.*--maj/);
  });
});
