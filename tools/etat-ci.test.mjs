// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { classerEtat, message } from './etat-ci.mjs';

const run = (conclusion, status = 'completed') => ({ status, conclusion, html_url: 'https://github.com/o/r/actions/runs/1' });

describe('état du contrôle Qualité (v24.6)', () => {
  it('Actions désactivé ou aucun passage : non exécuté, jamais en échec', () => {
    expect(classerEtat({ permissions: { enabled: false }, run: run('failure'), jobs: [] }).etat).toBe('non-execute');
    expect(classerEtat({ permissions: { enabled: true }, run: null, jobs: null }).etat).toBe('non-execute');
  });
  it('démarrage refusé (organisation, action non autorisée, forfait) : non exécuté', () => {
    expect(classerEtat({ permissions: null, run: run('startup_failure'), jobs: null }).etat).toBe('non-execute');
    expect(classerEtat({ permissions: null, run: run('failure'), jobs: [] }).etat).toBe('non-execute');
    expect(classerEtat({ permissions: null, run: run('failure'), jobs: [{ steps: [] }] }).etat).toBe('non-execute');
  });
  it('vrai échec : l’étape en cause est nommée', () => {
    const r = classerEtat({
      permissions: { enabled: true },
      run: run('failure'),
      jobs: [{ steps: [{ name: 'npm run check:lot', conclusion: 'failure' }] }],
    });
    expect(r.etat).toBe('echec');
    expect(r.raison).toMatch(/check:lot/);
  });
  it('réussi, en cours, annulé, sauté', () => {
    expect(classerEtat({ permissions: null, run: run('success'), jobs: [] }).etat).toBe('reussi');
    expect(classerEtat({ permissions: null, run: run(null, 'in_progress'), jobs: [] }).etat).toBe('en-cours');
    expect(classerEtat({ permissions: null, run: run('cancelled'), jobs: [] }).etat).toBe('annule');
    expect(classerEtat({ permissions: null, run: run('skipped'), jobs: [] }).etat).toBe('non-execute');
  });
  it('le message « non exécuté » dit que ce n’est pas un échec et donne la référence locale', () => {
    const m = message({ etat: 'non-execute', raison: 'x' });
    expect(m).toMatch(/pas un échec/);
    expect(m).toMatch(/check:lot/);
  });
});
