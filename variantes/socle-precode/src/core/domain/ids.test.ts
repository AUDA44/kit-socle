import { describe, expect, it } from 'vitest';
import { estIdAleatoire, formaterRef, idAleatoire, idUnique, numeroRef, prochaineRef, type SourceAleatoire } from './ids';

describe('références', () => {
  it('prochaineRef', () => {
    expect(prochaineRef('CTR', ['CTR-001', 'CTR-012'])).toBe('CTR-013');
    expect(prochaineRef('CTR', [])).toBe('CTR-001');
    expect(prochaineRef('CMD', ['CTR-050', 'CMD-009', 'cmd-002 '])).toBe('CMD-010');
    expect(prochaineRef('LOT', ['LOT-05', 'LOT-xx', 'LOT-'], 2)).toBe('LOT-06');
    expect(prochaineRef('FAC', new Set(['FAC-014']))).toBe('FAC-015');
    expect(prochaineRef('CTR', ['CTR-999'])).toBe('CTR-1000');
    expect(prochaineRef('LOT', ['LOT-99'], 2)).toBe('LOT-100');
  });

  it('numeroRef / formaterRef', () => {
    expect(numeroRef('CTR', 'CTR-031')).toBe(31);
    expect(numeroRef('CTR', 'CMD-031')).toBeNull();
    expect(numeroRef('CTR', 'CTR-031b')).toBeNull();
    expect(formaterRef('LOT', 5, 2)).toBe('LOT-05');
    expect(formaterRef('FAC', 14)).toBe('FAC-014');
    expect(formaterRef('CMD', 42, 4)).toBe('CMD-0042');
  });
});

describe('identifiants aléatoires', () => {
  it('forme prefixe_ + 8 caractères', () => {
    const id = idAleatoire('p');
    expect(id).toMatch(/^p_[a-z0-9]{8}$/);
    expect(estIdAleatoire(id, 'p')).toBe(true);
    expect(estIdAleatoire(id, 'ex')).toBe(false);
    expect(estIdAleatoire('ex_ABCDEFGH')).toBe(false);
  });

  it('source aléatoire injectable', () => {
    const zeros: SourceAleatoire = (n) => new Uint8Array(n);
    expect(idAleatoire('ex', zeros)).toBe('ex_aaaaaaaa');
  });

  it('pas de doublon sur 2 000 tirages', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => idAleatoire('ex')));
    expect(ids.size).toBe(2000);
  });

  it('idUnique évite les identifiants existants', () => {
    let appel = 0;
    const sequence: SourceAleatoire = (n) => new Uint8Array(n).fill(appel++);
    expect(idUnique('p', new Set(['p_aaaaaaaa']), sequence)).toBe('p_bbbbbbbb');
    const constante: SourceAleatoire = (n) => new Uint8Array(n);
    expect(() => idUnique('p', new Set(['p_aaaaaaaa']), constante)).toThrow(/identifiant/);
  });
});
