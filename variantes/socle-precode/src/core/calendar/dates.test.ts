import { describe, expect, it } from 'vitest';
import { dateDe, ecartJours, estDateValide, jourOuvrePrecedentOuEgal, jourOuvreSuivant, jourSemaineIso, listeJoursOuvres } from './dates';

describe('estDateValide', () => {
  it.each([
    ['2026-10-19', true],
    ['2000-01-01', true],
    ['2099-12-31', true],
    ['1999-12-31', false],
    ['2100-01-01', false],
    ['2026-02-30', false],
    ['2026-13-01', false],
    ['19/10/2026', false],
    ['', false],
  ])('%s → %s', (v, attendu) => {
    expect(estDateValide(v)).toBe(attendu);
  });

  it('null et undefined ne sont pas valides', () => {
    expect(estDateValide(null)).toBe(false);
    expect(estDateValide(undefined)).toBe(false);
  });
});

describe('ecartJours', () => {
  it('compte les jours calendaires, passage à l’heure d’hiver compris', () => {
    expect(ecartJours('2026-10-19', '2026-10-19')).toBe(0);
    expect(ecartJours('2026-10-01', '2026-10-31')).toBe(30);
    expect(ecartJours('2026-10-24', '2026-10-27')).toBe(3);
    expect(ecartJours('2026-10-27', '2026-10-24')).toBe(-3);
    expect(ecartJours('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('jours', () => {
  it('jour ISO de la semaine', () => {
    expect(jourSemaineIso('2026-11-02')).toBe(1);
    expect(jourSemaineIso('2026-11-04')).toBe(3);
    expect(jourSemaineIso('2026-11-08')).toBe(7);
  });

  it('dateDe accepte une date ou un horodatage', () => {
    expect(dateDe('2026-10-15T09:00:00.000Z')).toBe('2026-10-15');
    expect(dateDe('2026-10-15')).toBe('2026-10-15');
    expect(dateDe('n’importe quoi')).toBeNull();
    expect(dateDe(null)).toBeNull();
  });

  it('liste des jours ouvrés : 11 novembre et week-ends exclus', () => {
    const jours = listeJoursOuvres('2026-11-02', '2026-11-13');
    expect(jours).toHaveLength(9);
    expect(jours).not.toContain('2026-11-11');
    expect(listeJoursOuvres('2026-11-13', '2026-11-02')).toEqual([]);
  });

  it('jour ouvré précédent et suivant', () => {
    expect(jourOuvrePrecedentOuEgal('2026-11-15')).toBe('2026-11-13');
    expect(jourOuvrePrecedentOuEgal('2026-11-13')).toBe('2026-11-13');
    expect(jourOuvreSuivant('2026-10-30')).toBe('2026-11-02');
    expect(jourOuvreSuivant('2026-11-10')).toBe('2026-11-12');
  });
});
