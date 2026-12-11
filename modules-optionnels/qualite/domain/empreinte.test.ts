import { describe, expect, it } from 'vitest';
import { empreinte, formaterNombre, formaterTaille, noteCarbone, volumeSaisi, VOLUMES_DEFAUT } from './empreinte';

const MO = 1024 * 1024;

describe('empreinte', () => {
  it('estime 3,77 Mo à environ 0,25 g par ouverture', () => {
    const e = empreinte(3.77 * MO, VOLUMES_DEFAUT);
    expect(e.gParOuverture).toBeCloseTo(0.2469, 3);
    expect(Math.round(e.gParOuverture * 100) / 100).toBe(0.25);
    // 5 utilisateurs × 10 ouvertures × 220 jours = 11 000 ouvertures par an
    expect(e.kgParAn).toBeCloseTo((e.gParOuverture * 11000) / 1000, 6);
    expect(e.kgParAn).toBeCloseTo(2.72, 2);
    expect(e.kwhParAn).toBeCloseTo(((3.77 * MO) / 1e9) * 0.3 * 11000, 6);
  });
  it('vaut zéro pour zéro octet et ignore un poids négatif', () => {
    for (const octets of [0, -5]) {
      const e = empreinte(octets, VOLUMES_DEFAUT);
      expect(e.gParOuverture).toBe(0);
      expect(e.kgParAn).toBe(0);
      expect(e.kwhParAn).toBe(0);
    }
  });
  it('1 Go (10⁹ octets) : 0,194 kWh × 52 g + 0,106 kWh × 494 g', () => {
    const e = empreinte(1e9, { utilisateurs: 1, ouverturesParJour: 1, joursParAn: 1 });
    expect(e.gParOuverture).toBeCloseTo(0.194 * 52 + 0.106 * 494, 6);
    expect(e.kwhParAn).toBeCloseTo(0.3, 6);
  });
  it('évolue proportionnellement aux volumes', () => {
    const base = empreinte(MO, VOLUMES_DEFAUT);
    const double = empreinte(MO, { ...VOLUMES_DEFAUT, utilisateurs: 10 });
    expect(double.kgParAn).toBeCloseTo(2 * base.kgParAn, 9);
    expect(double.gParOuverture).toBeCloseTo(base.gParOuverture, 9);
  });
  it('donne la part de fabrication (environ 84 %)', () => {
    expect(empreinte(MO, VOLUMES_DEFAUT).partFabrication).toBeCloseTo(52.364 / 62.452, 6);
  });
  it('définit les volumes par défaut 5 / 10 / 220', () => {
    expect(VOLUMES_DEFAUT).toEqual({ utilisateurs: 5, ouverturesParJour: 10, joursParAn: 220 });
  });
});

describe('noteCarbone', () => {
  it('note 0 octet A+ et 3,77 Mo F', () => {
    expect(noteCarbone(0)).toBe('A+');
    expect(noteCarbone(3.77 * MO)).toBe('F');
  });
  it('applique les limites hautes incluses de l’échelle (en Ko)', () => {
    const cas: [number, string][] = [
      [272.51, 'A+'],
      [272.52, 'A'],
      [531.15, 'A'],
      [531.16, 'B'],
      [975.85, 'B'],
      [975.86, 'C'],
      [1410.39, 'C'],
      [1410.4, 'D'],
      [1875.01, 'D'],
      [1875.02, 'E'],
      [2419.56, 'E'],
      [2419.57, 'F'],
    ];
    for (const [ko, note] of cas) expect(noteCarbone(ko * 1000), `${ko} Ko`).toBe(note);
  });
});

describe('formaterNombre', () => {
  it('met une virgule décimale et groupe les milliers avec une espace fine', () => {
    expect(formaterNombre(0.2159, 2)).toBe('0,22');
    expect(formaterNombre(1234567.891, 1)).toBe('1 234 567,9');
    expect(formaterNombre(12)).toBe('12');
    expect(formaterNombre(999.5, 0)).toBe('1 000');
  });
});

describe('formaterTaille', () => {
  it('écrit en Mo à partir de 1 Mo et en Ko en dessous', () => {
    expect(formaterTaille(3.77 * MO)).toBe('3,77 Mo');
    expect(formaterTaille(MO)).toBe('1,00 Mo');
    expect(formaterTaille(0)).toBe('0 Ko');
    expect(formaterTaille(1536)).toBe('1,5 Ko');
    expect(formaterTaille(2048)).toBe('2 Ko');
    expect(formaterTaille(300 * 1024)).toBe('300 Ko');
  });
});

describe('volumeSaisi', () => {
  it('lit un entier d’au moins 1', () => {
    expect(volumeSaisi('12')).toBe(12);
    expect(volumeSaisi('7,9')).toBe(7);
    expect(volumeSaisi('')).toBe(1);
    expect(volumeSaisi('abc')).toBe(1);
    expect(volumeSaisi('0')).toBe(1);
    expect(volumeSaisi('-4')).toBe(1);
  });
});
