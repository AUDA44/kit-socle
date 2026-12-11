import { describe, expect, it } from 'vitest';
import { analyserSaisie, estDateReelle } from './logiqueSaisieDate';

describe('logiqueSaisieDate', () => {
  it('accepte une date réelle hors 2000-2099 (date de naissance)', () => {
    expect(estDateReelle('1974-11-15')).toBe(true);
    expect(estDateReelle('2150-01-01')).toBe(true);
    expect(analyserSaisie('15/11/1974')).toEqual({ etat: 'valide', iso: '1974-11-15' });
  });
  it('refuse une date qui n’existe pas ou mal formée', () => {
    expect(estDateReelle('2026-02-31')).toBe(false);
    expect(estDateReelle('0999-01-01')).toBe(false);
    expect(estDateReelle('2026-2-3')).toBe(false);
    expect(estDateReelle(null)).toBe(false);
    expect(analyserSaisie('31/02/2026')).toEqual({ etat: 'inexistante' });
  });
});
