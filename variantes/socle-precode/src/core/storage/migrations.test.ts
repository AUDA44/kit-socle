import { describe, expect, it } from 'vitest';
import { MIGRATIONS, SchemaTropRecentError, migrer, type Migration } from './migrations';

const fichier = { collection: 'tickets', schema: 1, version: 3, updatedAt: '2026-10-19T21:10:00.000Z', updatedBy: 'x', records: [] };

describe('migrations', () => {
  it('format courant : aucune migration', () => {
    expect(MIGRATIONS).toEqual({});
    const r = migrer(fichier, 'tickets.json');
    expect(r).toEqual({ donnees: fichier, depuis: 1, migre: false });
  });

  it('format plus récent refusé avec un message clair', () => {
    expect(() => migrer({ ...fichier, schema: 2 }, 'tickets.json')).toThrow(SchemaTropRecentError);
    expect(() => migrer({ ...fichier, schema: 2 }, 'tickets.json')).toThrow(/tickets\.json a été enregistré par une version plus récente/);
  });

  it('valeurs inattendues laissées à la validation', () => {
    expect(migrer(null, 'x.json').migre).toBe(false);
    expect(migrer([1], 'x.json').donnees).toEqual([1]);
    expect(migrer({ schema: '1' }, 'x.json').donnees).toEqual({ schema: '1' });
  });

  it('applique les migrations successives (chaîne simulée)', () => {
    const chaine: Record<number, Migration> = {
      1: (f) => ({ ...f, renomme: f.records }),
      2: (f) => {
        return Object.fromEntries(Object.entries(f).filter(([cle]) => cle !== 'records'));
      },
    };
    const r = migrer(fichier, 'tickets.json', chaine, 3);
    expect(r.migre).toBe(true);
    expect(r.depuis).toBe(1);
    expect(r.donnees).toEqual({ ...fichier, schema: 3, records: undefined, renomme: [] } as unknown);
    expect(r.donnees).not.toHaveProperty('records');
  });

  it('migration manquante signalée', () => {
    expect(() => migrer(fichier, 'tickets.json', {}, 2)).toThrow(/Migration manquante du format 1 vers 2/);
  });
});
