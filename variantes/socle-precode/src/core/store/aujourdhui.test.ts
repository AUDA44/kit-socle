import { afterEach, describe, expect, it, vi } from 'vitest';
import { aujourdhuiCourant, definirContexte, lireApp, reinitialiserApp, suivreAujourdhui } from './useApp';

/** Date du jour de l'état : figée (démonstration, tests) ou date du poste relue au moment de l'action. */
describe('date du jour de l’état', () => {
  afterEach(() => {
    reinitialiserApp();
    vi.useRealTimers();
  });

  const contexte = { utilisateur: 'test', codeProjet: 'DEMO-2026', personneId: null };

  it('figée : la date donnée reste, quelle que soit l’heure du poste', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 7, 0, 5) });
    definirContexte({ ...contexte, aujourdhui: '2026-11-22' });
    expect(aujourdhuiCourant()).toBe('2026-11-22');
    expect(lireApp().ui).toEqual({ aujourdhui: '2026-11-22', dateDuPoste: false });
  });

  it('date du poste : celle de l’horloge (la date donnée est ignorée), puis le jour suivant dès qu’il commence', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 6, 23, 59) });
    definirContexte({ ...contexte, aujourdhui: '2031-01-01', dateDuPoste: true });
    expect(lireApp().ui.aujourdhui).toBe('2026-12-06');
    const vus: string[] = [];
    const arret = suivreAujourdhui((j) => vus.push(j));
    vi.setSystemTime(new Date(2026, 11, 7, 0, 0, 1));
    // Aucune lecture : l'état garde la date ; la première action datée la relit et la publie.
    expect(lireApp().ui.aujourdhui).toBe('2026-12-06');
    expect(aujourdhuiCourant()).toBe('2026-12-07');
    expect(lireApp().ui.aujourdhui).toBe('2026-12-07');
    expect(aujourdhuiCourant()).toBe('2026-12-07');
    expect(vus).toEqual(['2026-12-07']);
    arret();
  });

  it('un second appel de contexte (changement de projet) ne remet jamais une date dépassée', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 7, 9, 0) });
    definirContexte({ ...contexte, aujourdhui: '2026-12-04', dateDuPoste: true });
    expect(lireApp().ui.aujourdhui).toBe('2026-12-07');
  });
});
