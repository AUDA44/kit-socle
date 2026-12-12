// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LIGNES_MAX, cible, resumer, verifier } from './verifier-types.mjs';

const R = '/projet';
const edit = (file_path, tool_name = 'Edit') => cible({ tool_name, tool_input: { file_path } }, R);
const OUTILS = dirname(fileURLToPath(import.meta.url));
const KIT = join(OUTILS, '..');

describe('hook de typecheck après modification (v24)', () => {
  it('ne vise que les fichiers .ts et .tsx du projet, modifiés par Edit, Write ou MultiEdit', () => {
    expect(edit('/projet/src/modules/a/ui/Liste.tsx')).toEqual({ dossier: R, fichier: 'src/modules/a/ui/Liste.tsx' });
    expect(edit('src/core/x.ts', 'Write')).toEqual({ dossier: R, fichier: 'src/core/x.ts' });
    for (const f of ['/projet/README.md', '/projet/tools/a.mjs', '/ailleurs/a.ts', '/projet/node_modules/x/a.ts'])
      expect(edit(f), f).toBeNull();
    expect(cible({ tool_name: 'Bash', tool_input: { command: 'ls' } }, R)).toBeNull();
    expect(cible({}, R)).toBeNull();
  });

  it('construction parallèle : typecheck dans le worktree du Constructeur', () => {
    expect(edit('/projet/.claude/worktrees/F04/src/modules/b/domain/calc.ts')).toEqual({
      dossier: join(R, '.claude', 'worktrees', 'F04'),
      fichier: 'src/modules/b/domain/calc.ts',
    });
  });

  it('signale les erreurs du fichier touché, y compris écrites avec des antislashs (Windows)', () => {
    const sortie = [
      'src\\a.ts(3,5): error TS2322: Type "string" is not assignable to type "number".',
      'src/b.tsx(1,1): error TS2304: Cannot find name "x".',
      'src/a.ts(9,1): error TS2554: Expected 1 arguments, but got 0.',
    ].join('\n');
    const m = resumer(sortie, 'src/a.ts', 'linux');
    expect(m).toContain('src/a.ts(3,5)');
    expect(m).toContain('src/a.ts(9,1)');
    expect(m).not.toContain('src/b.tsx(1,1)');
    expect(m).toContain('1 erreur(s) dans d');
  });

  it('se tait quand les erreurs sont toutes dans d’autres fichiers', () => {
    expect(resumer('src/b.ts(1,1): error TS2304: Cannot find name "x".', 'src/a.ts', 'linux')).toBeNull();
  });

  it('casse du chemin ignorée sous Windows et macOS seulement', () => {
    const sortie = 'Src/A.ts(1,1): error TS1: x';
    expect(resumer(sortie, 'src/a.ts', 'win32')).toContain('Src/A.ts(1,1)');
    expect(resumer(sortie, 'src/a.ts', 'darwin')).toContain('Src/A.ts(1,1)');
    expect(resumer(sortie, 'src/a.ts', 'linux')).toBeNull();
  });

  it('un échec sans erreur localisée (configuration) est signalé, pas tu', () => {
    const m = resumer("error TS18003: No inputs were found in config file 'tsconfig.json'.", 'src/a.ts', 'linux');
    expect(m).toContain('Typecheck impossible');
    expect(m).toContain('TS18003');
  });

  it('plafonne la liste pour ne pas noyer l’agent', () => {
    const sortie = Array.from({ length: LIGNES_MAX + 5 }, (_, i) => `src/a.ts(${i + 1},1): error TS1: x`).join('\n');
    const m = resumer(sortie, 'src/a.ts', 'linux');
    expect(m.split('\n').filter((l) => l.startsWith('src/a.ts(')).length).toBe(LIGNES_MAX);
    expect(m).toContain('… et 5 autres');
  });

  it('lance tsc --noEmit dans le bon dossier ; se tait sans node_modules, si tsc réussit ou dépasse le délai', () => {
    const vide = mkdtempSync(join(tmpdir(), 'types-'));
    expect(verifier({ dossier: vide, fichier: 'src/a.ts' }, () => ({ status: 1, stdout: 'src/a.ts(1,1): error TS1: x' }))).toBeNull();

    const projet = mkdtempSync(join(tmpdir(), 'types-'));
    mkdirSync(join(projet, 'node_modules', 'typescript', 'bin'), { recursive: true });
    writeFileSync(join(projet, 'node_modules', 'typescript', 'bin', 'tsc'), '');
    writeFileSync(join(projet, 'tsconfig.json'), '{}');
    const c = { dossier: projet, fichier: 'src/a.ts' };
    const appels = [];
    const espion = (resultat) => (cmd, args, options) => (appels.push({ cmd, args, options }), resultat);
    expect(verifier(c, espion({ status: 0, stdout: '' }))).toBeNull();
    expect(appels[0].args.slice(1)).toEqual(['--noEmit', '--pretty', 'false']);
    expect(appels[0].args[0]).toBe(join(projet, 'node_modules', 'typescript', 'bin', 'tsc'));
    expect(appels[0].options.cwd).toBe(projet);
    expect(verifier(c, espion({ status: null, error: new Error('ETIMEDOUT') }))).toBeNull();
    expect(verifier(c, espion({ status: 2, stdout: 'src/a.ts(1,1): error TS1: x' }))).toContain('src/a.ts(1,1)');
  });
});

// Chemin réel du hook : script lancé comme par Claude Code (JSON sur stdin, CLAUDE_PROJECT_DIR), vrai tsc (3 compilations,
// ~20 s). Lancé dans le dépôt du kit (dossier variantes/), où l'outil peut changer, ou avec KIT_TESTS_OUTILS=1 ; sauté dans
// une application, où l'outil est protégé par les garde-fous et ne change qu'à la mise à jour du kit (v24.2).
const TSC_REEL = existsSync(join(KIT, 'variantes')) || process.env.KIT_TESTS_OUTILS === '1';
describe('hook lancé comme par Claude Code', () => {
  const projet = mkdtempSync(join(tmpdir(), 'types-hook-'));
  mkdirSync(join(projet, 'src'));
  symlinkSync(join(KIT, 'node_modules'), join(projet, 'node_modules'), 'junction');
  writeFileSync(join(projet, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, noEmit: true }, include: ['src'] }));
  writeFileSync(join(projet, 'src', 'propre.ts'), 'export const n: number = 1;\n');
  writeFileSync(join(projet, 'src', 'faux.ts'), 'export const n: number = "texte";\n');
  // Outils atteints par un lien (jonction sous Windows) : argv[1] diffère du chemin réel du module.
  const lien = join(mkdtempSync(join(tmpdir(), 'types-lien-')), 'outils');
  symlinkSync(OUTILS, lien, 'junction');

  const lancer = (fichier, { env = {}, script = join(OUTILS, 'verifier-types.mjs'), entree } = {}) =>
    spawnSync(process.execPath, [script], {
      input: entree ?? JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: join(projet, 'src', fichier) } }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: projet, KIT_VERIF_TYPES: '', ...env },
      encoding: 'utf8',
    });

  it.runIf(TSC_REEL)(
    'fichier en erreur : code 2, erreur sur stderr',
    () => {
      const r = lancer('faux.ts');
      expect(r.status).toBe(2);
      expect(r.stderr).toMatch(/src\/faux\.ts\(1,14\): error TS2322/);
    },
    30_000,
  );

  it.runIf(TSC_REEL)(
    'fichier propre (erreur ailleurs) : code 0, aucun message',
    () => {
      const r = lancer('propre.ts');
      expect(r.status).toBe(0);
      expect(r.stderr).toBe('');
    },
    30_000,
  );

  it('KIT_VERIF_TYPES=0 et JSON invalide : code 0 sans rien lancer', () => {
    expect(lancer('faux.ts', { env: { KIT_VERIF_TYPES: '0' } }).status).toBe(0);
    expect(lancer('faux.ts', { entree: '{pas du json' }).status).toBe(0);
  });

  it.runIf(TSC_REEL)(
    'script atteint par un lien symbolique : le hook s’exécute quand même',
    () => {
      expect(lancer('faux.ts', { script: join(lien, 'verifier-types.mjs') }).status).toBe(2);
    },
    30_000,
  );

  it('hook de sécurité atteint par un lien symbolique : il bloque toujours', () => {
    const r = spawnSync(process.execPath, [join(lien, 'garde-claude.mjs')], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push --force' } }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: projet },
      encoding: 'utf8',
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('Commande bloquée');
  });
});
