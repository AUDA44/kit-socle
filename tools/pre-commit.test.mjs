// @vitest-environment node
// Contrôles du commit (v24.6) : paquets de fichiers (Windows), panne ≠ détection, worktree, verrou d'une installation neuve.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { CONTENU_HOOK } from './installer-hooks.mjs';
import { baseDesOutils, decisionVerrou, paquets, sens } from './pre-commit.mjs';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const aNettoyer = [];
afterAll(() => aNettoyer.forEach((d) => rmSync(d, { recursive: true, force: true })));
const dossier = (prefixe = 'pre commit ') => {
  const d = mkdtempSync(join(tmpdir(), prefixe));
  aNettoyer.push(d);
  return d;
};

describe('paquets de fichiers', () => {
  it('1 000 fichiers aux noms longs : chaque ligne de commande reste sous la limite de Windows', () => {
    const fichiers = Array.from({ length: 1000 }, (_, i) => `src/modules/un-dossier-au-nom-assez-long/fichier numero ${i}.ts`);
    const lots = paquets(fichiers);
    expect(lots.flat()).toEqual(fichiers);
    for (const lot of lots) {
      expect(lot.join(' ').length + lot.length * 2).toBeLessThan(8000);
      expect(lot.length).toBeLessThanOrEqual(200);
    }
    expect(lots.length).toBeGreaterThan(5);
  });
  it('liste vide : aucun paquet', () => expect(paquets([])).toEqual([]));
});

describe('panne ≠ détection', () => {
  it('lit le code de sortie de chaque outil', () => {
    expect(sens('prettier', { status: 0 })).toBe('ok');
    expect(sens('prettier', { status: 1 })).toBe('trouve');
    expect(sens('prettier', { status: 2 })).toBe('panne');
    expect(sens('eslint', { status: 2 })).toBe('panne');
    expect(sens('eslint', { status: null, signal: 'SIGKILL' })).toBe('panne');
    expect(sens('secretlint', { error: new Error('E2BIG') })).toBe('panne');
    expect(sens('secretlint', { status: 1, stdout: '[{"filePath":"a","messages":[{"message":"clé"}]}]' })).toBe('trouve');
    expect(sens('secretlint', { status: 1, stdout: 'La ligne de commande est trop longue.' })).toBe('panne');
    expect(sens('secretlint', { status: 2, stderr: 'Error: Not found target files' })).toBe('panne');
  });
});

describe('verrou des contrôles', () => {
  const v = Buffer.from('{"empreintes":{}}');
  it('installation neuve : verrou absent de HEAD et identique à celui du zip du kit', () => {
    expect(decisionVerrou({ indexe: true, dansHead: false, contenuIndexe: v, contenuDuZip: Buffer.from(v) })).toEqual({
      ok: true,
      installation: true,
    });
  });
  it('refus : verrou déjà présent dans l’historique, ou kit déjà dans HEAD (« git mv » puis réintroduction)', () => {
    expect(decisionVerrou({ indexe: true, dansHead: false, dejaEuVerrou: true, contenuIndexe: v, contenuDuZip: v }).ok).toBe(false);
    expect(decisionVerrou({ indexe: true, dansHead: false, kitDansHead: true, contenuIndexe: v, contenuDuZip: v }).ok).toBe(false);
  });
  it('refus : verrou neuf différent du zip, sans zip, ou verrou déjà présent et modifié', () => {
    expect(decisionVerrou({ indexe: true, dansHead: false, contenuIndexe: v, contenuDuZip: Buffer.from('{}') }).ok).toBe(false);
    expect(decisionVerrou({ indexe: true, dansHead: false, contenuIndexe: v, contenuDuZip: null }).ok).toBe(false);
    expect(decisionVerrou({ indexe: true, dansHead: true, contenuIndexe: v, contenuDuZip: v }).message).toMatch(/garde-fous:valider/);
  });
  it('suppression du verrou : refusée, sauf validation humaine', () => {
    expect(decisionVerrou({ indexe: true, supprime: true, dansHead: true }).message).toMatch(/ne se supprime pas/);
    expect(decisionVerrou({ indexe: true, supprime: true, valide: true, dansHead: true }).ok).toBe(true);
  });
  it('validation humaine, ou verrou non indexé : accepté', () => {
    expect(decisionVerrou({ indexe: true, valide: true, dansHead: true }).ok).toBe(true);
    expect(decisionVerrou({ indexe: false }).ok).toBe(true);
  });
});

describe('dossier de travail séparé (worktree) sans node_modules', () => {
  it('outils du dossier principal repris s’ils sont à la même version, sinon « npm ci », jamais un secret', () => {
    const principal = dossier();
    const travail = dossier();
    mkdirSync(join(principal, 'node_modules'));
    writeFileSync(join(principal, 'package-lock.json'), '{"v":1}');
    writeFileSync(join(travail, 'package-lock.json'), '{"v":1}');
    expect(baseDesOutils(travail, principal)).toEqual({ base: principal, emprunte: true });
    writeFileSync(join(travail, 'package-lock.json'), '{"v":2}');
    expect(baseDesOutils(travail, principal).erreur).toMatch(/npm ci/);
    expect(baseDesOutils(travail, null).erreur).toMatch(/npm ci/);
    expect(baseDesOutils(travail, null).erreur).not.toMatch(/secret/);
    mkdirSync(join(travail, 'node_modules'));
    expect(baseDesOutils(travail, principal)).toEqual({ base: travail });
  });
});

describe('hook installé', () => {
  it('délègue à tools/pre-commit.mjs, sans xargs', () => {
    expect(CONTENU_HOOK).toMatch(/exec node tools\/pre-commit\.mjs/);
    expect(CONTENU_HOOK).not.toMatch(/xargs/);
  });
});

// Faux secret assemblé à l'exécution : écrit en clair, il ferait échouer « npm run secrets » sur le kit lui-même.
const FAUX_SECRET = [
  'aws_access_key_id = AKIA',
  '2E0A8F3B244C9986\naws_secret_access_key = Yz4EJlxlbcLJdg8TB4w',
  'fIwA7KCeRxvE1uB2VIsF8\n',
].join('');

describe('commit réel de 1 000 fichiers (dépôt neuf, outils du kit)', () => {
  const projet = dossier('commit mille ');
  const git = (...a) => execFileSync('git', a, { cwd: projet, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  mkdirSync(join(projet, 'tools'));
  for (const f of ['pre-commit.mjs', 'mettre-a-jour-kit.mjs', 'manifeste-kit.mjs', 'principal.mjs'])
    copyFileSync(join(KIT, 'tools', f), join(projet, 'tools', f));
  // Garde-fous : hors sujet ici (testés à part), remplacés par un contrôle qui passe.
  writeFileSync(join(projet, 'tools', 'garde-fous.mjs'), 'process.exit(0);\n');
  for (const f of ['.secretlintrc.json', '.secretlintignore', '.prettierrc.json', 'package.json'])
    copyFileSync(join(KIT, f), join(projet, f));
  symlinkSync(join(KIT, 'node_modules'), join(projet, 'node_modules'), 'junction');
  writeFileSync(join(projet, '.gitignore'), 'node_modules\ntools/\n');
  for (let i = 0; i < 1000; i++) {
    mkdirSync(join(projet, 'docs', `dossier ${i % 10}`), { recursive: true });
    writeFileSync(join(projet, 'docs', `dossier ${i % 10}`, `note numero ${i} avec un nom long.txt`), `note ${i}\n`);
  }
  const commit = () =>
    spawnSync(process.execPath, [join(projet, 'tools', 'pre-commit.mjs')], {
      cwd: projet,
      encoding: 'utf8',
      env: { ...process.env, GARDE_FOUS_VALIDE: '' },
    });

  it('passe : tous les fichiers analysés par paquets', { timeout: 120_000 }, () => {
    git('add', '-A');
    const r = commit();
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
  it('un vrai secret parmi les 1 000 : refusé comme secret', { timeout: 120_000 }, () => {
    writeFileSync(join(projet, 'docs', 'dossier 3', 'cles.txt'), FAUX_SECRET);
    git('add', '-A');
    const r = commit();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/secret potentiel/);
    git('rm', '-q', '--cached', 'docs/dossier 3/cles.txt');
    rmSync(join(projet, 'docs', 'dossier 3', 'cles.txt'));
  });
  it('fichier nommé comme une option (« --secretlintrc=… ») : ne neutralise pas la recherche de secrets', { timeout: 120_000 }, () => {
    writeFileSync(join(projet, 'vide.json'), '{"rules":[]}\n');
    writeFileSync(join(projet, '--secretlintrc=vide.json'), '');
    writeFileSync(join(projet, 'docs', 'cles.txt'), FAUX_SECRET);
    git('add', '-A');
    const r = commit();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/secret potentiel/);
    git('rm', '-q', '--cached', '--', '--secretlintrc=vide.json', 'vide.json', 'docs/cles.txt');
    for (const f of ['--secretlintrc=vide.json', 'vide.json', 'docs/cles.txt']) rmSync(join(projet, f));
  });
  it(
    'fichier indexé puis corrigé ou supprimé sur le disque : refusé (on ne contrôle que ce qui sera committé)',
    { timeout: 60_000 },
    () => {
      writeFileSync(join(projet, 'docs', 'fuite.txt'), FAUX_SECRET);
      git('add', 'docs/fuite.txt');
      writeFileSync(join(projet, 'docs', 'fuite.txt'), 'propre\n');
      expect(commit().stderr).toMatch(/différent\(s\) sur le disque/);
      rmSync(join(projet, 'docs', 'fuite.txt'));
      expect(commit().stderr).toMatch(/différent\(s\) sur le disque/);
      git('rm', '-q', '--cached', 'docs/fuite.txt');
    },
  );
  it('outil introuvable : refusé comme panne, jamais comme secret', { timeout: 60_000 }, () => {
    rmSync(join(projet, 'node_modules'));
    mkdirSync(join(projet, 'node_modules'));
    git('add', '-A');
    const r = commit();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/outil en panne, pas une détection/);
    expect(r.stderr).not.toMatch(/secret potentiel/);
  });
});
