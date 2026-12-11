import { describe, expect, it } from 'vitest';
import { formaterDate, formaterEuros, formaterPourcent } from './format';

const plat = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('formats d’affichage', () => {
  it('montants en centimes : euros entiers sans décimales, centimes sinon', () => {
    expect(plat(formaterEuros(1_250_000))).toBe('12 500 €');
    expect(plat(formaterEuros(850_050))).toBe('8 500,50 €');
    expect(plat(formaterEuros(0))).toBe('0 €');
    expect(formaterEuros(null)).toBe('—');
    expect(formaterEuros(Number.NaN)).toBe('—');
  });

  it('dates ISO en JJ/MM/AAAA', () => {
    expect(formaterDate('2026-11-22')).toBe('22/11/2026');
    expect(formaterDate('2026-11-22T10:00:00Z')).toBe('22/11/2026');
    expect(formaterDate(null)).toBe('—');
    expect(formaterDate('demain')).toBe('demain');
  });

  it('pourcentages', () => {
    expect(plat(formaterPourcent(25))).toBe('25 %');
    expect(formaterPourcent(undefined)).toBe('—');
  });
});
