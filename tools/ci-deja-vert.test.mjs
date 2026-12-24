import { describe, expect, it } from 'vitest';
import { chercher, ETAPE_COMPLETE } from './ci-deja-vert.mjs';

const ARBRE = 'a'.repeat(40);
const maintenant = Date.parse('2026-12-24T12:00:00Z');
const passage = (p = {}) => ({
  id: 7,
  conclusion: 'success',
  path: '.github/workflows/qualite.yml',
  head_repository: { full_name: 'moi/appli' },
  run_started_at: '2026-12-24T10:00:00Z',
  html_url: 'https://exemple.test/7',
  ...p,
});
const artefact = (a = {}) => ({ name: `arbre-${ARBRE}`, expired: false, workflow_run: { id: 7 }, ...a });
const api =
  ({ p = passage(), artefacts = [artefact()], etapes = [{ name: ETAPE_COMPLETE, conclusion: 'success' }] } = {}) =>
  (chemin) =>
    chemin.includes('/artifacts?') ? { artifacts: artefacts } : chemin.endsWith('/jobs') ? { jobs: [{ steps: etapes }] } : p;
const essai = (o, plus = {}) => chercher({ arbre: ARBRE, depot: 'moi/appli', passageActuel: '99', maintenant, api: api(o), ...plus });

describe('GitHub : même code déjà contrôlé', () => {
  it('même arbre, passage récent et complet : trouvé', () => expect(essai()?.id).toBe(7));
  it('refus au moindre doute', () => {
    expect(essai({ artefacts: [] })).toBe(null); // cet arbre n’a jamais été contrôlé (ex. branche en retard sur main)
    expect(essai({ artefacts: [artefact({ expired: true })] })).toBe(null);
    expect(essai({ artefacts: [artefact({ workflow_run: { id: 99 } })] })).toBe(null); // soi-même
    expect(essai({ artefacts: [artefact({ name: 'arbre-autre' })] })).toBe(null);
    expect(essai({ p: passage({ path: '.github/workflows/autre.yml' }) })).toBe(null);
    expect(essai({ etapes: [{ name: ETAPE_COMPLETE, conclusion: 'skipped' }] })).toBe(null); // passage lui-même repris
    expect(essai({ etapes: [{ name: 'garde-fous', conclusion: 'success' }] })).toBe(null); // demande garde-fous/…
    expect(essai({ p: passage({ run_started_at: '2026-12-20T10:00:00Z' }) })).toBe(null); // trop ancien
    expect(essai({ p: passage({ head_repository: { full_name: 'autre/copie' } }) })).toBe(null); // copie externe
    expect(essai({ p: passage({ head_repository: null }) })).toBe(null);
    expect(essai({ p: passage({ conclusion: 'failure' }) })).toBe(null);
    expect(essai({}, { arbre: undefined })).toBe(null);
  });
});
