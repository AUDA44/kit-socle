// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { basculerSection, cleMenuPlie, deplierSectionActive, lireSectionsPliees, memoriserSectionsPliees } from './menuPliable';

/** Stockage en mémoire : le `localStorage` expérimental de Node masque celui de jsdom. */
function stockageMemoire(): Storage {
  const donnees = new Map<string, string>();
  return {
    get length() {
      return donnees.size;
    },
    clear: () => donnees.clear(),
    getItem: (cle) => donnees.get(cle) ?? null,
    key: (i) => [...donnees.keys()][i] ?? null,
    removeItem: (cle) => void donnees.delete(cle),
    setItem: (cle, valeur) => void donnees.set(cle, String(valeur)),
  };
}

describe('menu pliable', () => {
  const origine = Object.getOwnPropertyDescriptor(window, 'localStorage');
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: stockageMemoire(), configurable: true });
  });
  afterEach(() => {
    if (origine) Object.defineProperty(window, 'localStorage', origine);
  });

  it('clé propre à chaque compte, sans identifiant en clair', () => {
    const a = cleMenuPlie('k.diallo.demo');
    expect(a).toMatch(/^socle\.menu-plie\.[0-9a-f]{8}$/);
    expect(a).not.toContain('diallo');
    expect(cleMenuPlie('k.diallo.demo')).toBe(a);
    expect(cleMenuPlie('l.martin.demo')).not.toBe(a);
    expect(cleMenuPlie(null)).toBe('socle.menu-plie.anonyme');
  });

  it('toutes les sections dépliées par défaut', () => {
    expect(lireSectionsPliees(cleMenuPlie('admin.demo')).size).toBe(0);
  });

  it('mémorise les sections pliées et les relit ; aucune pliée : clé retirée', () => {
    const cle = cleMenuPlie('admin.demo');
    memoriserSectionsPliees(cle, new Set(['Données', 'Métier']));
    expect(localStorage.getItem(cle)).toBe('["Données","Métier"]');
    expect([...lireSectionsPliees(cle)].sort()).toEqual(['Données', 'Métier']);
    // Autre compte du même poste : son propre état.
    expect(lireSectionsPliees(cleMenuPlie('l.martin.demo')).size).toBe(0);
    memoriserSectionsPliees(cle, new Set());
    expect(localStorage.getItem(cle)).toBeNull();
  });

  it('valeur illisible ou stockage indisponible : dépliées, sans erreur', () => {
    const cle = cleMenuPlie('admin.demo');
    localStorage.setItem(cle, '{pas du json');
    expect(lireSectionsPliees(cle).size).toBe(0);
    localStorage.setItem(cle, '{"Métier":true}');
    expect(lireSectionsPliees(cle).size).toBe(0);
    localStorage.setItem(cle, '["Métier", 3]');
    expect([...lireSectionsPliees(cle)]).toEqual(['Métier']);
    const enPanne = {
      getItem: () => {
        throw new Error('refusé');
      },
      setItem: () => {
        throw new Error('plein');
      },
      removeItem: () => {
        throw new Error('refusé');
      },
    };
    Object.defineProperty(window, 'localStorage', { value: enPanne, configurable: true });
    expect(lireSectionsPliees(cle).size).toBe(0);
    expect(() => memoriserSectionsPliees(cle, new Set(['Métier']))).not.toThrow();
  });

  it('basculer plie puis déplie', () => {
    const plie = basculerSection(new Set(), 'Métier');
    expect([...plie]).toEqual(['Métier']);
    expect(basculerSection(plie, 'Métier').size).toBe(0);
  });

  it('la section de l’écran courant est dépliée à l’arrivée, les autres gardent leur état', () => {
    const pliees = new Set(['Métier', 'Données']);
    expect([...deplierSectionActive(pliees, 'Métier')]).toEqual(['Données']);
    expect(deplierSectionActive(pliees, 'Accueil')).toBe(pliees);
    expect(deplierSectionActive(pliees, null)).toBe(pliees);
  });
});
