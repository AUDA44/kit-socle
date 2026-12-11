import { describe, expect, it } from 'vitest';
import { cleSemaineIso, libelleSemaine, lundiSemaine, semaineIso, semainesConsecutives } from './semaines';

describe('semaineIso', () => {
  it('calcule la semaine ISO courante', () => {
    expect(semaineIso('2026-10-19')).toEqual({ annee: 2026, semaine: 43 });
    expect(semaineIso('2026-10-25')).toEqual({ annee: 2026, semaine: 43 });
    expect(semaineIso('2026-10-26')).toEqual({ annee: 2026, semaine: 44 });
  });

  it('gère les semaines à cheval sur deux années', () => {
    expect(semaineIso('2021-01-03')).toEqual({ annee: 2020, semaine: 53 });
    expect(semaineIso('2024-12-30')).toEqual({ annee: 2025, semaine: 1 });
    expect(semaineIso('2026-01-01')).toEqual({ annee: 2026, semaine: 1 });
    expect(semaineIso('2027-01-01')).toEqual({ annee: 2026, semaine: 53 });
  });

  it('produit une clé triable', () => {
    expect(cleSemaineIso('2026-03-02')).toBe('2026-S10');
    expect(cleSemaineIso('2026-01-05') < cleSemaineIso('2026-03-02')).toBe(true);
  });
});

describe('lundiSemaine, libelleSemaine, semainesConsecutives', () => {
  it('ramène une date au lundi de sa semaine ISO', () => {
    expect(lundiSemaine('2026-10-19')).toBe('2026-10-19');
    expect(lundiSemaine('2026-10-25')).toBe('2026-10-19');
    expect(lundiSemaine('2026-11-11')).toBe('2026-11-09');
    expect(lundiSemaine('2027-01-01')).toBe('2026-12-28');
  });

  it('donne le libellé court S43', () => {
    expect(libelleSemaine('2026-10-21')).toBe('S43');
    expect(libelleSemaine('2026-01-01')).toBe('S01');
  });

  it('liste les lundis de semaines consécutives', () => {
    expect(semainesConsecutives('2026-10-21', 3)).toEqual(['2026-10-19', '2026-10-26', '2026-11-02']);
    expect(semainesConsecutives('2026-10-21', 0)).toEqual([]);
  });
});
