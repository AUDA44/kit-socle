import { describe, expect, it, vi } from 'vitest';
import { creerStoreRacine } from './store';

describe('store racine', () => {
  it('enregistre des tranches indépendantes', () => {
    const store = creerStoreRacine();
    const filtres = store.enregistrerSlice('tickets', { recherche: '' });
    const vue = store.enregistrerSlice('planning', { zoom: 1 });
    filtres.modifier((s) => ({ ...s, recherche: 'ANO' }));
    expect(filtres.lire()).toEqual({ recherche: 'ANO' });
    expect(vue.lire()).toEqual({ zoom: 1 });
    expect(store.api.getState()).toEqual({ tickets: { recherche: 'ANO' }, planning: { zoom: 1 } });
    expect(store.slices()).toEqual(['tickets', 'planning']);
  });

  it('refuse une tranche enregistrée deux fois', () => {
    const store = creerStoreRacine();
    store.enregistrerSlice('tickets', 0);
    expect(() => store.enregistrerSlice('tickets', 1)).toThrow(/déjà enregistrée/);
  });

  it('notifie seulement les abonnés de la tranche modifiée', () => {
    const store = creerStoreRacine();
    const a = store.enregistrerSlice('a', 0);
    const b = store.enregistrerSlice('b', 0);
    const surA = vi.fn();
    const arret = a.abonner(surA);
    b.modifier((n) => n + 1);
    a.modifier((n) => n + 1);
    a.modifier((n) => n);
    arret();
    a.modifier((n) => n + 1);
    expect(surA).toHaveBeenCalledTimes(1);
    expect(surA).toHaveBeenCalledWith(1);
  });
});
