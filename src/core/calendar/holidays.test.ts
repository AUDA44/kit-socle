import { describe, expect, it } from 'vitest';
import { estOuvre, joursFeries, joursOuvres, paques } from './holidays';

describe('Pâques', () => {
  it.each([
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
  ])('%i → %s', (annee, attendu) => {
    expect(paques(annee)).toBe(attendu);
  });
});

describe('jours fériés 2026', () => {
  it('compte 11 jours en métropole', () => {
    expect(joursFeries(2026)).toHaveLength(11);
  });
  it('place les fêtes mobiles', () => {
    const dates = joursFeries(2026).map((j) => j.date);
    expect(dates).toContain('2026-04-06'); // lundi de Pâques
    expect(dates).toContain('2026-05-14'); // Ascension
    expect(dates).toContain('2026-05-25'); // lundi de Pentecôte
  });
  it('gère la journée de solidarité et l’Alsace-Moselle', () => {
    expect(joursFeries(2026, { pentecoteChomee: false })).toHaveLength(10);
    expect(joursFeries(2026, { alsaceMoselle: true })).toHaveLength(13);
  });
});

describe('jours ouvrés', () => {
  it('exclut week-ends et fériés', () => {
    expect(estOuvre('2026-11-11')).toBe(false); // mercredi férié
    expect(estOuvre('2026-10-17')).toBe(false); // samedi
    // Recette DF 102 : 06/10 → 28/10/2026 = 17 jours ouvrés
    expect(joursOuvres('2026-10-06', '2026-10-28')).toBe(17);
    // Semaine du 09/11/2026 avec le 11 novembre : 4 jours
    expect(joursOuvres('2026-11-09', '2026-11-13')).toBe(4);
  });
});
