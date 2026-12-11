import { describe, expect, it } from 'vitest';
import {
  ariaSort,
  comparerValeurs,
  filtrerLignes,
  formaterNombre,
  libellePlage,
  normaliserTexte,
  paginer,
  sensSuivant,
  trierLignes,
} from './logiqueTableau';

describe('comparerValeurs', () => {
  it('compare nombres, textes à la française et dates', () => {
    expect(comparerValeurs(2, 10)).toBeLessThan(0);
    expect(comparerValeurs('Éric', 'Zoé')).toBeLessThan(0);
    expect(comparerValeurs('ligne 2', 'ligne 10')).toBeLessThan(0);
    expect(comparerValeurs(new Date(2026, 0, 2), new Date(2026, 0, 1))).toBeGreaterThan(0);
    expect(comparerValeurs(false, true)).toBeLessThan(0);
  });
  it('place les valeurs vides en dernier', () => {
    expect(comparerValeurs(null, 1)).toBeGreaterThan(0);
    expect(comparerValeurs('', 'a')).toBeGreaterThan(0);
    expect(comparerValeurs(undefined, undefined)).toBe(0);
  });
});

describe('trierLignes', () => {
  const lignes = [
    { id: 'a', v: 3 },
    { id: 'b', v: null },
    { id: 'c', v: 1 },
    { id: 'd', v: 3 },
    { id: 'e', v: 2 },
  ];
  it('trie en croissant, vides en dernier, de façon stable', () => {
    expect(trierLignes(lignes, (l) => l.v, 'asc').map((l) => l.id)).toEqual(['c', 'e', 'a', 'd', 'b']);
  });
  it('trie en décroissant, vides toujours en dernier, de façon stable', () => {
    expect(trierLignes(lignes, (l) => l.v, 'desc').map((l) => l.id)).toEqual(['a', 'd', 'e', 'c', 'b']);
  });
  it("ne modifie pas l'entrée", () => {
    const copie = [...lignes];
    trierLignes(lignes, (l) => l.v, 'asc');
    expect(lignes).toEqual(copie);
  });
});

describe('cycle de tri', () => {
  it('passe par croissant, décroissant puis aucun tri', () => {
    const t1 = sensSuivant(null, 'nom');
    expect(t1).toEqual({ cle: 'nom', sens: 'asc' });
    const t2 = sensSuivant(t1, 'nom');
    expect(t2).toEqual({ cle: 'nom', sens: 'desc' });
    expect(sensSuivant(t2, 'nom')).toBeNull();
    expect(sensSuivant(t2, 'age')).toEqual({ cle: 'age', sens: 'asc' });
  });
  it('donne la valeur aria-sort', () => {
    expect(ariaSort(null, 'nom')).toBe('none');
    expect(ariaSort({ cle: 'nom', sens: 'asc' }, 'nom')).toBe('ascending');
    expect(ariaSort({ cle: 'nom', sens: 'desc' }, 'nom')).toBe('descending');
    expect(ariaSort({ cle: 'nom', sens: 'desc' }, 'age')).toBe('none');
  });
});

describe('recherche', () => {
  const noms = ['Élodie Martin', 'Jean Dupont', 'Eloïse Durand'];
  it('ignore casse et accents et exige tous les mots', () => {
    expect(normaliserTexte('  ÉLODIE ')).toBe('elodie');
    expect(filtrerLignes(noms, 'elo', (n) => n)).toEqual(['Élodie Martin', 'Eloïse Durand']);
    expect(filtrerLignes(noms, 'jean dup', (n) => n)).toEqual(['Jean Dupont']);
    expect(filtrerLignes(noms, 'zzz', (n) => n)).toEqual([]);
    expect(filtrerLignes(noms, '   ', (n) => n)).toEqual(noms);
  });
});

describe('paginer', () => {
  const lignes = Array.from({ length: 2000 }, (_, i) => i);
  it('découpe la page demandée', () => {
    const p = paginer(lignes, 2, 25);
    expect(p.lignes[0]).toBe(25);
    expect(p.lignes).toHaveLength(25);
    expect(p).toMatchObject({ page: 2, nbPages: 80, premier: 26, dernier: 50, total: 2000 });
  });
  it('ramène la page dans les bornes et gère la dernière page partielle', () => {
    expect(paginer(lignes, 999, 30)).toMatchObject({ page: 67, premier: 1981, dernier: 2000 });
    expect(paginer(lignes, 0, 25).page).toBe(1);
  });
  it('gère une liste vide', () => {
    expect(paginer([], 3, 25)).toMatchObject({ lignes: [], page: 1, nbPages: 1, premier: 0, dernier: 0, total: 0 });
  });
  it('formate la plage à la française', () => {
    expect(formaterNombre(2000)).toBe('2 000');
    expect(libellePlage(paginer(lignes, 1, 25))).toBe('1–25 sur 2 000');
    expect(libellePlage(paginer([], 1, 25))).toBe('0 résultat');
  });
});
