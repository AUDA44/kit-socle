import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { deciderLot, empreinteLot, ETAPES_CI, ETAPES_LOT, ETAPES_REPRISE, principal } from './controle-lot.mjs';
import { NOTE_LOT, principal as verifierTache } from './verification-tache.mjs';

const dossiers = [];
afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const git = (racine, ...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const ecrire = (racine, f, texte = 'x') => {
  mkdirSync(dirname(join(racine, f)), { recursive: true });
  writeFileSync(join(racine, f), texte);
};
function projet() {
  const racine = mkdtempSync(join(tmpdir(), 'lot '));
  dossiers.push(racine);
  git(racine, 'init', '-q');
  git(racine, 'config', 'user.name', 'essai');
  git(racine, 'config', 'user.email', 'essai@exemple.test');
  ecrire(racine, '.gitignore', 'node_modules/\nreports/\ndist/\n.env.local\n');
  ecrire(racine, 'src/a.ts');
  ecrire(racine, 'plan/PROGRESS.md');
  ecrire(racine, 'plan/JOURNAL.md');
  ecrire(racine, 'node_modules/.package-lock.json', '{}');
  ecrire(racine, 'reports/qualite.json', '{}');
  ecrire(racine, 'package.json', '{"appFile":"App.html"}');
  ecrire(racine, 'dist/App.html', 'livré');
  git(racine, 'add', '-A');
  git(racine, 'commit', '-qm', 'depart');
  return racine;
}
const lancerLot = (racine, options = {}) => {
  const etapes = [];
  const code = principal({ racine, ci: false, journal: () => {}, lancer: (_r, e) => (etapes.push(e), 0), ...options });
  return { code, etapes };
};

// Plusieurs dépôts git par test : lent sous Windows.
describe('contrôle de lot : même code, un seul contrôle entier', { timeout: 60_000 }, () => {
  it('entier la première fois, repris ensuite, même après commit, journal et rapport de relecture', () => {
    const racine = projet();
    ecrire(racine, 'src/b.ts'); // pas encore commité au moment du contrôle
    expect(lancerLot(racine).etapes).toEqual(ETAPES_LOT);
    git(racine, 'add', '-A');
    git(racine, 'commit', '-qm', 'lot');
    ecrire(racine, 'plan/JOURNAL.md', 'fin de lot');
    ecrire(racine, 'plan/relectures/lot-1.md');
    ecrire(racine, 'docs/conformite/FICHE-RSE.md');
    expect(lancerLot(racine).etapes).toEqual(ETAPES_REPRISE);
  });

  it('le moindre changement utile refait tout : code, tests, plan, captures, dépendances', () => {
    for (const f of [
      'src/a.ts',
      'tests/e2e/x.spec.ts',
      'plan/PROGRESS.md',
      'docs/SPEC.md',
      'tests/e2e/__captures__/a-linux.png',
      'docs/conformite/RGAA-AUDIT.json',
      '.env.local',
      'dist/App.html',
      'reports/qualite.json',
      'node_modules/.package-lock.json',
    ]) {
      const racine = projet();
      lancerLot(racine);
      ecrire(racine, f, 'autre contenu');
      expect(lancerLot(racine).etapes, f).toEqual(ETAPES_LOT);
    }
  });

  it('fichier supprimé, --forcer, GitHub, rapport absent : contrôle entier', () => {
    const racine = projet();
    lancerLot(racine);
    expect(lancerLot(racine, { args: ['--forcer'] }).etapes).toEqual(ETAPES_LOT);
    expect(lancerLot(racine, { ci: true }).etapes).toEqual(ETAPES_CI);
    rmSync(join(racine, 'reports'), { recursive: true });
    expect(lancerLot(racine).etapes).toEqual(ETAPES_LOT);
    lancerLot(racine, { lancer: (r) => (ecrire(r, 'reports/qualite.json', '{}'), 0) });
    expect(lancerLot(racine).etapes).toEqual(ETAPES_REPRISE);
    rmSync(join(racine, 'src/a.ts'));
    expect(lancerLot(racine).etapes).toEqual(ETAPES_LOT);
  });

  it('échec : s’arrête, ne note rien ; un échec pendant une reprise reste un échec', () => {
    const racine = projet();
    const erreur = console.error;
    console.error = () => {};
    try {
      const vus = [];
      const rouge = (nom) => (_r, e) => (vus.push(e), e === nom ? 1 : 0);
      expect(lancerLot(racine, { lancer: rouge('npm run budget') }).code).toBe(1);
      expect(vus.at(-1)).toBe('npm run budget');
      expect(existsSync(join(racine, NOTE_LOT))).toBe(false);
      lancerLot(racine);
      expect(lancerLot(racine, { lancer: rouge('npm run secrets') }).code).toBe(1);
      expect(lancerLot(racine, { args: ['--vite'] }).code).toBe(2);
    } finally {
      console.error = erreur;
    }
  });

  it('un rouge annule l’ancien vert : contrôle forcé, interrompu, ou tâche en échec', () => {
    const erreur = console.error;
    console.error = () => {};
    try {
      for (const rouge of [
        (r) => lancerLot(r, { args: ['--forcer'], lancer: (_r, e) => (e === 'npm run e2e:lot' ? 1 : 0) }),
        (r) => {
          try {
            lancerLot(r, {
              args: ['--forcer'],
              lancer: () => {
                throw new Error('interrompu');
              },
            });
          } catch {
            // coupure en plein contrôle
          }
        },
        (r) => verifierTache({ racine: r, args: ['--complet'], lancer: () => 1, journal: () => {} }),
      ]) {
        const racine = projet();
        lancerLot(racine);
        expect(lancerLot(racine).etapes).toEqual(ETAPES_REPRISE);
        rouge(racine);
        expect(lancerLot(racine).etapes).toEqual(ETAPES_LOT);
      }
    } finally {
      console.error = erreur;
    }
  });

  it('variable d’environnement de construction ou de test changée : contrôle entier', () => {
    const racine = projet();
    lancerLot(racine);
    process.env.VITE_ESSAI_LOT = 'x';
    try {
      expect(lancerLot(racine).etapes).toEqual(ETAPES_LOT);
    } finally {
      delete process.env.VITE_ESSAI_LOT;
    }
  });

  it('fichier modifié pendant le contrôle : pas noté comme vérifié', () => {
    const racine = projet();
    lancerLot(racine, { lancer: (r) => (ecrire(r, 'src/a.ts', 'pendant'), 0) });
    expect(lancerLot(racine).etapes).toEqual(ETAPES_LOT);
  });

  it('plus de 24 h, date future ou note illisible : contrôle entier', () => {
    const base = { empreinte: 'e', produits: 'p', maintenant: Date.parse('2026-12-24T12:00:00Z') };
    const note = (date) => ({ empreinte: 'e', produits: 'p', date });
    expect(deciderLot({ ...base, note: note('2026-12-24T09:00:00Z') }).reprise).toBe(true);
    expect(deciderLot({ ...base, note: note('2026-12-23T11:00:00Z') }).reprise).toBe(false);
    expect(deciderLot({ ...base, note: note('2027-01-01T00:00:00Z') }).reprise).toBe(false);
    expect(deciderLot({ ...base, note: note('n’importe quoi') }).reprise).toBe(false);
    expect(deciderLot({ ...base, produits: null, note: { empreinte: 'e', produits: null, date: '2026-12-24T09:00:00Z' } }).reprise).toBe(
      false,
    );
    expect(deciderLot({ ...base, empreinte: null, note: { empreinte: null, date: '2026-12-24T09:00:00Z' } }).reprise).toBe(false);
  });

  it('hors git : pas d’empreinte, donc jamais de reprise', () => {
    const racine = mkdtempSync(join(tmpdir(), 'sans-git-'));
    dossiers.push(racine);
    expect(empreinteLot(racine)).toBe(null);
  });

  it('GitHub : captures d’abord, et aucun contrôle perdu', () => {
    expect(ETAPES_CI.slice(0, 2)).toEqual(['npm run build', 'npm run e2e:lot -- --grep Capture']);
    expect(ETAPES_CI).toContain('npm run e2e:lot -- --grep-invert Capture');
    for (const e of ETAPES_LOT.filter((x) => x !== 'npm run e2e:lot')) expect(ETAPES_CI).toContain(e);
    // « Capture » ne vise que les captures : aucun autre test du lot ne porte ce mot dans son titre.
    const dossier = join(import.meta.dirname, '..', 'tests', 'e2e', 'lot');
    for (const f of ['a11y', 'clavier', 'mobile', 'sobriete'])
      expect(readFileSync(join(dossier, `${f}.lot.spec.ts`), 'utf8')).not.toMatch(/test(?:\.describe)?\(\s*['"`][^'"`]*Capture/);
  });
});
