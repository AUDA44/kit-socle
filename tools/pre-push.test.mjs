import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENU_PRE_PUSH, installerHooks } from './installer-hooks.mjs';

const dossiers = [];
afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
function depot() {
  const d = mkdtempSync(join(tmpdir(), 'envoi '));
  dossiers.push(d);
  execFileSync('git', ['init', '-q'], { cwd: d });
  return d;
}
const lireHook = (d) => readFileSync(join(d, '.git', 'hooks', 'pre-push'), 'utf8');

describe('avertissement avant envoi (v24.7)', () => {
  it('installé avec le hook de commit ; un hook pre-push du projet n’est jamais remplacé', () => {
    const d = depot();
    installerHooks(d);
    expect(lireHook(d)).toBe(CONTENU_PRE_PUSH);
    const autre = depot();
    mkdirSync(join(autre, '.git', 'hooks'), { recursive: true });
    writeFileSync(join(autre, '.git', 'hooks', 'pre-push'), '#!/bin/sh\ngit lfs pre-push "$@"\n');
    installerHooks(autre);
    expect(lireHook(autre)).toMatch(/git lfs/);
    // pre-push impossible à écrire : le hook de commit, lui, est installé.
    const casse = depot();
    mkdirSync(join(casse, '.git', 'hooks', 'pre-push'), { recursive: true });
    installerHooks(casse);
    expect(readFileSync(join(casse, '.git', 'hooks', 'pre-commit'), 'utf8')).toMatch(/pre-commit\.mjs/);
  });

  it('prévient si un garde-fou n’est pas validé, et n’empêche jamais l’envoi', () => {
    const d = depot();
    mkdirSync(join(d, 'tools'));
    for (const f of ['pre-push.mjs', 'principal.mjs', 'coffre.mjs', 'garde-fous.mjs'])
      cpSync(join(import.meta.dirname, f), join(d, 'tools', f));
    mkdirSync(join(d, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(d, '.github', 'workflows', 'qualite.yml'), 'name: Qualité\n');
    writeFileSync(join(d, 'package.json'), '{}');
    const lancer = () => spawnSync(process.execPath, ['tools/pre-push.mjs'], { cwd: d, input: '', encoding: 'utf8' });
    expect(lancer()).toMatchObject({ status: 0, stderr: '' }); // pas de verrou : rien à dire
    writeFileSync(join(d, 'garde-fous.lock.json'), '{"empreintes":{}}');
    const r = lancer();
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/non validé/);
    writeFileSync(join(d, 'garde-fous.lock.json'), 'illisible');
    expect(lancer().status).toBe(0);
  });
});
