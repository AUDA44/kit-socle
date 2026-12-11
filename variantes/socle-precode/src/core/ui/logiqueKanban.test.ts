import { describe, expect, it, vi } from 'vitest';
import {
  colonneVoisine,
  decider,
  etatLimite,
  libelleCompteur,
  libelleCompteurAccessible,
  messageDeplacement,
  placerCartes,
} from './logiqueKanban';

const COLONNES = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
interface Carte {
  id: number;
  col: string;
}

describe('placerCartes', () => {
  it("place chaque carte dans sa colonne en gardant l'ordre et fournit toutes les colonnes", () => {
    const cartes: Carte[] = [
      { id: 1, col: 'b' },
      { id: 2, col: 'a' },
      { id: 3, col: 'b' },
    ];
    const { parColonne, orphelines } = placerCartes(COLONNES, cartes, (c) => c.col);
    expect(parColonne['a']?.map((c) => c.id)).toEqual([2]);
    expect(parColonne['b']?.map((c) => c.id)).toEqual([1, 3]);
    expect(parColonne['c']).toEqual([]);
    expect(orphelines).toEqual([]);
  });

  it('isole les cartes dont la colonne est inconnue', () => {
    const { parColonne, orphelines } = placerCartes(COLONNES, [{ id: 9, col: 'zzz' }], (c) => c.col);
    expect(orphelines).toEqual([{ id: 9, col: 'zzz' }]);
    expect(Object.values(parColonne).flat()).toEqual([]);
  });
});

describe('limites (WIP)', () => {
  it('distingue sans limite, sous la limite, atteinte et dépassée', () => {
    expect(etatLimite(5, undefined)).toBe('aucune');
    expect(etatLimite(5, 0)).toBe('aucune');
    expect(etatLimite(2, 3)).toBe('ok');
    expect(etatLimite(3, 3)).toBe('atteinte');
    expect(etatLimite(4, 3)).toBe('depassee');
  });

  it('formate les compteurs visible et accessible', () => {
    expect(libelleCompteur(3, undefined)).toBe('3');
    expect(libelleCompteur(3, 5)).toBe('3 / 5');
    expect(libelleCompteurAccessible(1, undefined)).toBe('1 carte');
    expect(libelleCompteurAccessible(2, 3)).toBe('2 cartes sur une limite de 3');
    expect(libelleCompteurAccessible(3, 3)).toBe('3 cartes, limite de 3 atteinte');
    expect(libelleCompteurAccessible(4, 3)).toBe('4 cartes, limite de 3 dépassée');
  });
});

describe('colonneVoisine et messages', () => {
  it('donne la voisine ou null au bord', () => {
    expect(colonneVoisine(COLONNES, 'b', -1)).toBe('a');
    expect(colonneVoisine(COLONNES, 'b', 1)).toBe('c');
    expect(colonneVoisine(COLONNES, 'a', -1)).toBeNull();
    expect(colonneVoisine(COLONNES, 'c', 1)).toBeNull();
    expect(colonneVoisine(COLONNES, 'x', 1)).toBeNull();
  });

  it("formule l'annonce de déplacement", () => {
    expect(messageDeplacement('Réparer', 'En cours')).toBe('Carte Réparer déplacée vers En cours');
  });
});

describe('decider', () => {
  it('ne fait rien vers la même colonne et ne consulte pas peutDeplacer', () => {
    const peut = vi.fn(() => 'non');
    expect(decider('x', 'a', 'a', peut)).toEqual({ type: 'aucun' });
    expect(peut).not.toHaveBeenCalled();
  });

  it('refuse avec le message fourni, autorise sinon', () => {
    expect(decider('x', 'a', 'b', () => 'Interdit')).toEqual({ type: 'refus', message: 'Interdit' });
    expect(decider('x', 'a', 'b', () => null)).toEqual({ type: 'deplacer', vers: 'b' });
    expect(decider('x', 'a', 'b')).toEqual({ type: 'deplacer', vers: 'b' });
  });
});
