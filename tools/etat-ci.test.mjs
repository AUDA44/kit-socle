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
  it('branche sans demande de fusion (v24.8) : ni un échec, ni « non exécuté »', () => {
    const e = classerEtat({ permissions: { enabled: true }, run: null, jobs: null, branche: 'lot-2' });
    expect(e.etat).toBe('sans-demande');
    expect(message(e)).toMatch(/demande de fusion/);
    expect(classerEtat({ permissions: null, run: null, jobs: null, branche: 'main' }).etat).toBe('non-execute');
    expect(classerEtat({ permissions: { enabled: false }, run: null, jobs: null, branche: 'lot-2' }).etat).toBe('non-execute');
    // Demande ouverte sans passage : conflit ou Actions coupé, jamais « c'est normal ».
    const ouverte = classerEtat({ permissions: null, run: null, jobs: null, branche: 'lot-2', demande: true });
    expect(ouverte).toMatchObject({ etat: 'non-execute' });
    expect(ouverte.raison).toMatch(/conflit/);
    expect(classerEtat({ permissions: null, run: null, jobs: null, branche: 'lot-2', demande: null }).etat).toBe('inconnu');
    expect(classerEtat({ permissions: null, run: null, jobs: null, branche: 'lot-2' }).raison).toMatch(/--forcer/);
    expect(classerEtat({ permissions: null, run: run('success'), jobs: null, branche: 'garde-fous/1' }).etat).toBe('inconnu');
  });
  it('contrôle complet sauté (demande garde-fous/…) : jamais présenté comme un contrôle complet réussi', () => {
    const jobs = (conclusion) => [{ steps: [{ name: 'Run npm run check:lot', conclusion }] }];
    const partiel = classerEtat({ permissions: null, run: run('success'), jobs: jobs('skipped') });
    expect(partiel.etat).toBe('garde-fous');
    expect(message(partiel)).toMatch(/garde-fous contrôlés seulement/);
    expect(classerEtat({ permissions: null, run: run('success'), jobs: jobs('success') }).etat).toBe('reussi');
    // Nom de l'étape depuis la v24.7, et reprise d'un passage vert du même code.
    const etapes = (deja) => [
      {
        steps: [
          { name: 'Même code déjà contrôlé ?', conclusion: deja },
          { name: 'Contrôle complet', conclusion: 'skipped' },
        ],
      },
    ];
    expect(classerEtat({ permissions: null, run: run('success'), jobs: etapes('skipped') }).etat).toBe('garde-fous');
    expect(classerEtat({ permissions: null, run: run('success'), jobs: etapes('success') }).etat).toBe('reussi');
  });
  it('réussi, en cours, annulé, sauté', () => {
    expect(classerEtat({ permissions: null, run: run('success'), jobs: [] }).etat).toBe('reussi');
    expect(classerEtat({ permissions: null, run: run(null, 'in_progress'), jobs: [] }).etat).toBe('en-cours');
    expect(classerEtat({ permissions: null, run: run('cancelled'), jobs: [] }).etat).toBe('annule');
    expect(classerEtat({ permissions: null, run: run('skipped'), jobs: [] }).etat).toBe('non-execute');
  });
  it('résultat d’un autre commit : ce code n’est pas encore contrôlé (v24.7)', () => {
    const r = (conclusion) => ({ ...run(conclusion), head_sha: 'ancien00' });
    const etat = (o) =>
      classerEtat({ permissions: { enabled: true }, jobs: [{ steps: [{ name: 'x', conclusion: 'failure' }] }], tete: 'nouveau', ...o })
        .etat;
    expect(etat({ run: r('success') })).toBe('pas-envoye');
    expect(etat({ run: r('failure') })).toBe('pas-envoye');
    expect(etat({ run: r('success'), tete: 'ancien00' })).toBe('reussi');
    expect(etat({ run: null, envoye: false })).toBe('pas-envoye');
    // Actions coupé ou budget épuisé : reste « non exécuté », aucune autre machine ne contrôlera.
    expect(etat({ run: r('startup_failure') })).toBe('non-execute');
    expect(etat({ run: r('failure'), jobs: [{ steps: [] }] })).toBe('non-execute');
    expect(etat({ run: null, envoye: false, permissions: { enabled: false } })).toBe('non-execute');
    expect(message({ etat: 'pas-envoye', raison: 'x' })).toMatch(/pas encore/);
  });
  it('le message « non exécuté » dit que ce n’est pas un échec et donne la référence locale', () => {
    const m = message({ etat: 'non-execute', raison: 'x' });
    expect(m).toMatch(/pas un échec/);
    expect(m).toMatch(/check:lot/);
  });
});
