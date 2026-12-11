// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cocher, fusionner, horsPerimetre, lireFragment, retraitsDansCommuns, unionAjouts } from './fusion-taches.mjs';

const dossiers = [];
afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const tache = (id, modules, fichiersSocle = []) => ({ id, modules, fichiersSocle, dependances: [], toucheSocle: fichiersSocle.length > 0 });

describe('périmètre d’une tâche', () => {
  it('accepte le module, le fragment, les communs, les nouveaux E2E et les docs ; refuse le reste', () => {
    const c = (statut, chemin) => ({ statut, chemin });
    const changes = [
      c('A', 'src/modules/ventes/module.ts'),
      c('A', 'plan/journal/F04.md'),
      c('M', 'src/modules/index.ts'),
      c('A', 'tests/e2e/ventes.spec.ts'),
      c('M', 'docs/DATA_MODEL.md'),
      c('M', 'tests/e2e/smoke.spec.ts'),
      c('M', 'src/modules/clients/module.ts'),
      c('M', 'plan/PROGRESS.md'),
      c('M', 'src/core/store/store.ts'),
      c('M', 'tools/tracabilite.mjs'),
    ];
    expect(horsPerimetre(changes, tache('F04', ['ventes']))).toEqual([
      'tests/e2e/smoke.spec.ts',
      'src/modules/clients/module.ts',
      'plan/PROGRESS.md',
      'src/core/store/store.ts',
      'tools/tracabilite.mjs',
    ]);
    // Casse (Windows, macOS) et garde-fous : toujours refusés, même « déclarés » dans la tâche
    expect(horsPerimetre([c('A', 'docs/Socle/ARCHITECTURE.md'), c('M', 'docs/guide-ventes.md')], tache('F04', ['ventes']))).toEqual([
      'docs/Socle/ARCHITECTURE.md',
    ]);
    expect(horsPerimetre([c('M', 'tools/tracabilite.mjs')], tache('F05', ['ventes'], ['tools/']))).toEqual(['tools/tracabilite.mjs']);
    // Fichiers communs : seulement des ajouts
    expect(
      retraitsDansCommuns('3\t0\tsrc/modules/index.ts\n0\t40\tsrc/core/auth/permissions.test.ts\n0\t2\tsrc/modules/ventes/a.ts'),
    ).toEqual(['src/core/auth/permissions.test.ts']);
  });
});

describe('outils de fusion', () => {
  it('réunit deux séries d’ajouts, refuse une vraie modification', () => {
    const base = 'a\nb\nc';
    expect(unionAjouts(base, 'a\nb\nX\nc', 'a\nb\nY\nc')).toBe('a\nb\nX\nY\nc');
    expect(unionAjouts(base, 'a\nb\nc\nX', 'a\nb\nc\nY')).toBe('a\nb\nc\nX\nY');
    expect(unionAjouts(base, 'a\nB\nc', 'a\nb\nY\nc')).toBeNull();
    // Même ligne ajoutée des deux côtés : ambigu, refusé
    expect(unionAjouts(base, 'a\nb\nX\nY\nc', 'a\nb\nX\nZ\nc')).toBeNull();
    // Plusieurs zones (import + liste du registre) : chacune réunie séparément
    const reg = "import { A } from './a';\n\nexport const MODULES = [\n  A,\n];";
    const nous = "import { A } from './a';\nimport { B } from './b';\n\nexport const MODULES = [\n  A,\n  B,\n];";
    const eux = "import { A } from './a';\nimport { C } from './c';\n\nexport const MODULES = [\n  A,\n  C,\n];";
    expect(unionAjouts(reg, nous, eux)).toBe(
      "import { A } from './a';\nimport { B } from './b';\nimport { C } from './c';\n\nexport const MODULES = [\n  A,\n  B,\n  C,\n];",
    );
  });

  it('coche une tâche et lit un fragment de journal', () => {
    expect(cocher('- [ ] **F04** · Ventes → `plan/tasks/F04.md`', 'F04', 'ventes livrées', '2026-11-26')).toBe(
      '- [x] **F04** · Ventes → `plan/tasks/F04.md` — 2026-11-26 : ventes livrées (construction parallèle)',
    );
    expect(() => cocher('- [x] **F04** · Ventes', 'F04', 'x', 'd')).toThrow(/déjà cochée/);
    expect(lireFragment('Résumé : ventes livrées\n- F04 : écrans. Skills : interface-socle', 'F04')).toEqual({
      resume: 'ventes livrées',
      journal: ['- F04 : écrans. Skills : interface-socle'],
    });
    expect(() => lireFragment('- F04 : fait', 'F04')).toThrow(/Skills/);
    expect(() => lireFragment('- F04 : fait. Skills : aucun\n- F06 : autre. Skills : interface-socle', 'F04')).toThrow(/ne cite pas F04/);
  });
});

describe('fusion d’une vague (dépôt réel)', () => {
  const g = (racine, ...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8' }).trim();
  const ecrire = (racine, fichiers) => {
    for (const [f, c] of Object.entries(fichiers)) {
      mkdirSync(dirname(join(racine, f)), { recursive: true });
      writeFileSync(join(racine, f), c);
    }
  };
  function depot() {
    const racine = mkdtempSync(join(tmpdir(), 'fusion-'));
    dossiers.push(racine);
    g(racine, 'init', '-q', '-b', 'main');
    g(racine, 'config', 'user.email', 'test@exemple.fr');
    g(racine, 'config', 'user.name', 'Test');
    g(racine, 'config', 'core.hooksPath', '/dev/null');
    ecrire(racine, {
      'plan/PROGRESS.md':
        '## Lot 1 · Ventes\n- [ ] **F01** · A → `plan/tasks/F01.md`\n- [ ] **F02** · B → `plan/tasks/F02.md`\n- [ ] **F03** · C → `plan/tasks/F03.md`\n',
      'plan/JOURNAL.md': '# Journal\n',
      'plan/tasks/F01.md': '**Module** : `src/modules/a/` · **Dépend de** : aucune',
      'plan/tasks/F02.md': '**Module** : `src/modules/b/` · **Dépend de** : aucune',
      'plan/tasks/F03.md': '**Module** : `src/modules/c/` · **Dépend de** : aucune',
      'src/modules/index.ts': 'export const MODULES = [\n  socle,\n];\n',
    });
    g(racine, 'add', '-A');
    g(racine, 'commit', '-qm', 'cadrage');
    const branche = (id, mod, extra = {}) => {
      g(racine, 'switch', '-qc', `tache/${id}`, 'main');
      ecrire(racine, {
        [`src/modules/${mod}/index.ts`]: `export const ${mod} = 1;\n`,
        [`plan/journal/${id}.md`]: `Résumé : module ${mod}\n- ${id} : module ${mod}. Skills : aucun\n`,
        'src/modules/index.ts': `export const MODULES = [\n  socle,\n  ${mod},\n];\n`,
        ...extra,
      });
      g(racine, 'add', '-A');
      g(racine, 'commit', '-qm', id);
      g(racine, 'switch', '-q', 'main');
    };
    branche('F01', 'a');
    branche('F02', 'b');
    branche('F03', 'c', { 'plan/PROGRESS.md': 'triche\n' });
    return racine;
  }

  it('fusionne, réunit les ajouts du registre, refuse une branche hors périmètre, coche après contrôle vert', () => {
    const racine = depot();
    const r = fusionner(racine, ['F02', 'F01', 'F03'], { controle: () => true, date: '2026-11-26' });
    expect(r.fusionnees).toEqual(['F01', 'F02']);
    expect(r.refusees).toEqual([{ id: 'F03', raison: 'hors du périmètre de la tâche : plan/PROGRESS.md' }]);
    expect(readFileSync(join(racine, 'src/modules/index.ts'), 'utf8')).toBe('export const MODULES = [\n  socle,\n  a,\n  b,\n];\n');
    const progress = readFileSync(join(racine, 'plan/PROGRESS.md'), 'utf8');
    expect(progress).toContain('- [x] **F01** · A → `plan/tasks/F01.md` — 2026-11-26 : module a (construction parallèle)');
    expect(progress).toContain('- [ ] **F03**');
    expect(readFileSync(join(racine, 'plan/JOURNAL.md'), 'utf8')).toBe(
      '# Journal\n- F01 : module a. Skills : aucun\n- F02 : module b. Skills : aucun\n',
    );
    expect(g(racine, 'status', '--porcelain')).toBe('');
  });

  it('contrôle rouge : rien n’est coché ; relancée, la vague reconnaît les fusions faites', () => {
    const racine = depot();
    const rouge = fusionner(racine, ['F01'], { controle: () => false });
    expect(rouge.controle).toBe(false);
    expect(readFileSync(join(racine, 'plan/PROGRESS.md'), 'utf8')).toContain('- [ ] **F01**');
    const vert = fusionner(racine, ['F01'], { controle: () => true, date: '2026-11-26' });
    expect(vert).toMatchObject({ fusionnees: ['F01'], controle: true });
    expect(readFileSync(join(racine, 'plan/PROGRESS.md'), 'utf8')).toContain('- [x] **F01**');
  });

  it('refuse une branche sans travail propre, une tâche du socle, un fichier commun vidé ; l’arbre reste propre', () => {
    const racine = depot();
    g(racine, 'branch', '-f', 'tache/F03', 'main'); // branche créée par un sous-agent qui s'est arrêté
    expect(fusionner(racine, ['F03'], { controle: () => true }).refusees[0].raison).toMatch(/sans travail propre/);
    ecrire(racine, { 'plan/tasks/F02.md': '**Module** : `src/modules/b/` · **Socle touché** : `src/core/store/`' });
    g(racine, 'commit', '-qam', 'F02 touche le socle');
    expect(fusionner(racine, ['F02'], { controle: () => true }).refusees[0].raison).toMatch(/socle : à faire en séquentiel/);
    g(racine, 'switch', '-q', 'tache/F01');
    ecrire(racine, { 'src/modules/index.ts': 'export const MODULES = [];\n' });
    g(racine, 'commit', '-qam', 'vide le registre');
    g(racine, 'switch', '-q', 'main');
    expect(fusionner(racine, ['F01'], { controle: () => true }).refusees[0].raison).toMatch(/lignes retirées.*src\/modules\/index\.ts/);
    expect(g(racine, 'status', '--porcelain')).toBe('');
  });
});
