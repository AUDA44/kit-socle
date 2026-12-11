import { describe, expect, it } from 'vitest';
import {
  CheminInvalideError,
  depuisOctets,
  joindreChemin,
  normaliserChemin,
  segmentsChemin,
  segmentsFichier,
  serialiserJson,
  versOctets,
} from './adapter';

describe('chemins', () => {
  it('normalise séparateurs, ./ et / superflus', () => {
    expect(normaliserChemin('projets\\DEMO-2026\\tickets.json')).toBe('projets/DEMO-2026/tickets.json');
    expect(normaliserChemin('/./projets//DEMO-2026/')).toBe('projets/DEMO-2026');
    expect(segmentsChemin('')).toEqual([]);
    expect(segmentsChemin('/')).toEqual([]);
    expect(joindreChemin('projets/DEMO-2026', '_locks', 'a.lock')).toBe('projets/DEMO-2026/_locks/a.lock');
    expect(segmentsFichier('a/b/c.json')).toEqual({ dossier: ['a', 'b'], nom: 'c.json' });
  });

  it.each(['..', 'a/../b', 'a/b?.json', 'a/<b>', 'nom.', ' a', 'a\u0001'])('refuse « %s »', (chemin) => {
    expect(() => normaliserChemin(chemin)).toThrow(CheminInvalideError);
  });

  it('un chemin de fichier a au moins un segment', () => {
    expect(() => segmentsFichier('')).toThrow(CheminInvalideError);
  });

  it('UTF-8 aller-retour et JSON lisible', () => {
    expect(depuisOctets(versOctets('Clôture € — « ok »'))).toBe('Clôture € — « ok »');
    expect(serialiserJson({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}\n');
  });
});
