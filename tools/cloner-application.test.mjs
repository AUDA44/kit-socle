import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  A_CONFIRMER,
  cloner,
  exclu,
  fichierHtml,
  docApplication,
  lireModules,
  lireNom,
  remplacerNom,
  retirerCapturesLinux,
  retirerDuRegistre,
  retirerLignesDeTests,
  slug,
} from './cloner-application.mjs';

const REGISTRE = `import { SOCLE } from '@core/app/socle';
import { MODULE_ADMIN } from './admin';
import { MODULE_CLIENTS } from './clients';
import { MODULE_PROJETS } from './projets';

// prettier-ignore
export const MODULES: readonly ModuleDefinition[] = [
  MODULE_ADMIN,
  MODULE_CLIENTS,
  MODULE_PROJETS,
];
`;

const dossiers = [];
const temporaire = () => {
  const d = mkdtempSync(join(tmpdir(), 'clone-'));
  dossiers.push(d);
  return d;
};
afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function application(fichiers) {
  const r = temporaire();
  for (const [f, t] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(r, f)), { recursive: true });
    writeFileSync(join(r, f), t);
  }
  const git = (...a) => execFileSync('git', a, { cwd: r });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  return r;
}

const BASE = {
  '.kit/manifeste.json': JSON.stringify({ version: 'v18', variante: 'v1', modules: ['qualite'] }),
  'src/core/app/marque.ts': "export const NOM_APPLICATION = 'Suivi Atelier';\nexport const FICHIER_APPLICATION = 'Suivi-Atelier.html';\n",
  'package.json': JSON.stringify({ name: 'suivi-atelier', version: '1.2.0', appFile: 'Suivi-Atelier.html' }),
  'src/conformite.json': JSON.stringify({ version: 1, contacts: { dpo: 'DPO du groupe', responsableTraitement: 'Société X' } }),
  'src/modules/index.ts': REGISTRE,
  'src/modules/admin/index.ts': 'export const MODULE_ADMIN = {};\n',
  'src/modules/clients/index.ts': 'export const MODULE_CLIENTS = {};\n',
  'src/modules/projets/index.ts': "import { x } from '../clients/domain';\nexport const MODULE_PROJETS = {};\n",
  'src/core/auth/permissions.test.ts': "const ATTENDU = {\n  'clients.lire': [1],\n  'projets.lire': [1],\n};\n",
  'src/modules/droits.test.ts': "for (const d of [\n  'clients.lire',\n  'projets.lire',\n]) ok(d);\n",
  'tests/e2e/projets.spec.ts': "test('x', () => goto('#/projets'));\n",
  'tests/e2e/clients.spec.ts': "test('x', () => goto('#/clients'));\n",
  'docs/SPEC.md': '# Suivi Atelier\n\nLe Suivi Ateliers reste tel quel.\n',
  'AGENTS.md': '# Consignes (Suivi Atelier)\n',
  'fixtures/demo.json': '{}',
  'docs/references/maquette.html': '<html>client</html>',
  'plan/mises-a-jour/2026-11-25.md': 'rapport',
  'plan/PROGRESS.md': '# Plan\n',
  'plan/JOURNAL.md': '# Journal\n',
};

describe('cloner-application', () => {
  it('fonctions pures : nom, fichier, exclusions, registre, lignes de tests', () => {
    expect(slug('Suivi Atelier Été')).toBe('suivi-atelier-ete');
    expect(fichierHtml('Suivi Atelier Sud')).toBe('Suivi-Atelier-Sud.html');
    expect(exclu('docs/references/maquette.html')).toBe(true);
    expect(exclu('docs/references/README.md')).toBe(false);
    expect(exclu('src/modules/x.ts')).toBe(false);
    expect(lireModules(REGISTRE).map((m) => m.id)).toEqual(['admin', 'clients', 'projets']);
    const sans = retirerDuRegistre(REGISTRE, [{ id: 'projets', constante: 'MODULE_PROJETS' }]);
    expect(sans).not.toContain('PROJETS');
    expect(sans).toContain('  MODULE_CLIENTS,\n];');
    expect(
      retirerDuRegistre('export const MODULES: readonly M[] = [MODULE_ADMIN, MODULE_PROJETS];', [
        { id: 'projets', constante: 'MODULE_PROJETS' },
      ]),
    ).toBe('export const MODULES: readonly M[] = [MODULE_ADMIN, ];');
    expect(
      retirerLignesDeTests("  'projets.lire': [1],\n  'clients.lire': [1],\n  'x/projets.json',\n  // projets.lire en commentaire", [
        'projets',
      ]),
    ).toBe("  'clients.lire': [1],\n  'x/projets.json',\n  // projets.lire en commentaire");
    expect(retirerLignesDeTests("  'x/devis.json',\n  'devis.lire': [1],\n  'a',", ['devis'])).toBe("  'a',");
    // Une collection du socle n'est jamais retirée des tests, même si un module porte son nom.
    expect(retirerLignesDeTests("  'x/projets.json',\n", ['projets'])).toBe("  'x/projets.json',\n");
    // Une constante qui en prolonge une autre n'est pas touchée.
    expect(
      retirerDuRegistre('export const MODULES = [MODULE_PROJETS_BIS, MODULE_PROJETS];', [{ id: 'projets', constante: 'MODULE_PROJETS' }]),
    ).toBe('export const MODULES = [MODULE_PROJETS_BIS, ];');
    expect(lireNom("export const NOM_APPLICATION = 'Suivi d\u2019atelier';")).toBe('Suivi d’atelier');
    expect(lireNom('export const NOM_APPLICATION = "Suivi";')).toBe('Suivi');
    expect(lireNom('export const NOM_APPLICATION = `${X} bis`;')).toBeNull();
    expect(lireNom('export const AUTRE = 1;')).toBeNull();
    expect(remplacerNom('Atelier, Ateliers, Atelier.', 'Atelier', 'Garage')).toBe('Garage, Ateliers, Garage.');
    expect(docApplication('docs/SPEC.md')).toBe(true);
    expect(docApplication('README.md')).toBe(true);
    expect(docApplication('README_UTILISATEUR.md')).toBe(true);
    for (const f of ['docs/socle/UI.md', 'AGENTS.md', '.github/prompts/a.md', 'plan/JOURNAL.md', 'PROMPTS.md'])
      expect(docApplication(f)).toBe(false);
  });

  it('cas A : copie, nouvelle identité, contacts à confirmer, historique de l’original non copié, git neuf', () => {
    const source = application(BASE);
    const cible = join(temporaire(), 'clone');
    const r = cloner({ source, cible, nom: 'Suivi Atelier Sud', controle: false, journal: () => {}, date: new Date('2026-12-02') });
    expect(r.retires).toEqual([]);
    expect(readFileSync(join(cible, 'src/core/app/marque.ts'), 'utf8')).toContain("'Suivi Atelier Sud'");
    const pkg = JSON.parse(readFileSync(join(cible, 'package.json'), 'utf8'));
    expect([pkg.name, pkg.appFile, pkg.version]).toEqual(['suivi-atelier-sud', 'Suivi-Atelier-Sud.html', '0.1.0']);
    expect(JSON.parse(readFileSync(join(cible, 'src/conformite.json'), 'utf8')).contacts.dpo).toBe(A_CONFIRMER);
    expect(readFileSync(join(cible, 'docs/SPEC.md'), 'utf8')).toBe('# Suivi Atelier Sud\n\nLe Suivi Ateliers reste tel quel.\n');
    expect(readFileSync(join(cible, 'AGENTS.md'), 'utf8')).toBe('# Consignes (Suivi Atelier)\n');
    expect(existsSync(join(cible, 'fixtures/demo.json'))).toBe(true);
    expect(existsSync(join(cible, 'docs/references/maquette.html'))).toBe(false);
    expect(existsSync(join(cible, 'plan/mises-a-jour/2026-11-25.md'))).toBe(false);
    expect(JSON.parse(readFileSync(join(cible, '.kit/manifeste.json'), 'utf8')).cloneDe).toEqual({
      application: 'Suivi Atelier',
      le: '2026-12-02',
      modulesRetires: [],
    });
    expect(execFileSync('git', ['log', '--oneline'], { cwd: cible, encoding: 'utf8' }).trim().split('\n')).toHaveLength(2);
    expect(readFileSync(join(source, 'src/core/app/marque.ts'), 'utf8')).toContain("'Suivi Atelier'");
  });

  it('cas B : refuse un module gardé qui dépend d’un module retiré, puis retire proprement', () => {
    const source = application(BASE);
    expect(() =>
      cloner({ source, cible: join(temporaire(), 'c'), nom: 'X', modules: ['projets'], controle: false, journal: () => {} }),
    ).toThrow(/projets\/index.ts → clients/);
    expect(() =>
      cloner({ source, cible: join(temporaire(), 'c'), nom: 'X', modules: ['inconnu'], controle: false, journal: () => {} }),
    ).toThrow(/inconnus/);
    // Échec pendant la préparation : le clone à moitié créé est effacé.
    const casse = application({ ...BASE, 'src/conformite.json': '{pas du json' });
    const rate = join(temporaire(), 'rate');
    expect(() => cloner({ source: casse, cible: rate, nom: 'X', controle: false, journal: () => {} })).toThrow();
    expect(existsSync(rate)).toBe(false);
    const cible = join(temporaire(), 'b');
    const r = cloner({ source, cible, nom: 'CRM Clients', modules: ['clients'], controle: false, journal: () => {} });
    expect(r.retires).toEqual(['projets']);
    expect(existsSync(join(cible, 'src/modules/projets'))).toBe(false);
    expect(readFileSync(join(cible, 'src/modules/index.ts'), 'utf8')).not.toContain('PROJETS');
    expect(readFileSync(join(cible, 'src/core/auth/permissions.test.ts'), 'utf8')).not.toContain('projets.lire');
    expect(readFileSync(join(cible, 'src/modules/droits.test.ts'), 'utf8')).toBe("for (const d of [\n  'clients.lire',\n]) ok(d);\n");
    expect(r.aRecadrer.some((x) => x.includes('src/modules/droits.test.ts'))).toBe(true);
    expect(existsSync(join(cible, 'tests/e2e/projets.spec.ts'))).toBe(false);
    expect(existsSync(join(cible, 'tests/e2e/clients.spec.ts'))).toBe(true);
    expect(readFileSync(join(cible, 'plan/PROGRESS.md'), 'utf8')).toContain('R00 Recadrer le clone');
    expect(readFileSync(join(cible, 'docs/SPEC.md'), 'utf8')).toMatch(/^> \*\*Clone à recadrer/);
  });

  it('refuse sans manifeste, avec des modifications non committées ou une cible non vide', () => {
    const sansManifeste = application(Object.fromEntries(Object.entries(BASE).filter(([f]) => !f.startsWith('.kit/'))));
    expect(() => cloner({ source: sansManifeste, cible: join(temporaire(), 'c'), nom: 'X', controle: false })).toThrow(/manifeste/);
    const source = application(BASE);
    const pleine = temporaire();
    writeFileSync(join(pleine, 'f'), 'x');
    expect(() => cloner({ source, cible: pleine, nom: 'X', controle: false })).toThrow(/pas vide/);
    expect(() => cloner({ source, cible: join(source, 'sous-dossier'), nom: 'X', controle: false })).toThrow(/hors de l/);
    expect(() => cloner({ source, cible: join(temporaire(), 'c'), nom: '!!!', controle: false })).toThrow(/au moins une lettre/);
    writeFileSync(join(source, 'docs/SPEC.md'), 'modifié');
    expect(() => cloner({ source, cible: join(temporaire(), 'c'), nom: 'X', controle: false })).toThrow(/committées/);
  });
});

describe('captures de référence Linux (leçon v24.1)', () => {
  it('retire seulement les captures *-linux.png des dossiers __captures__', () => {
    const d = mkdtempSync(join(tmpdir(), 'captures-'));
    const cap = join(d, 'e2e', 'lot', '__captures__', 'captures.lot.spec.ts');
    mkdirSync(cap, { recursive: true });
    for (const f of ['accueil-linux.png', 'accueil-win32.png', 'accueil-darwin.png']) writeFileSync(join(cap, f), '');
    writeFileSync(join(d, 'e2e', 'logo-linux.png'), '');
    expect(retirerCapturesLinux(d)).toBe(1);
    expect(existsSync(join(cap, 'accueil-linux.png'))).toBe(false);
    expect(existsSync(join(cap, 'accueil-win32.png'))).toBe(true);
    expect(existsSync(join(cap, 'accueil-darwin.png'))).toBe(true);
    expect(existsSync(join(d, 'e2e', 'logo-linux.png'))).toBe(true);
    expect(retirerCapturesLinux(join(d, 'absent'))).toBe(0);
  });
});
