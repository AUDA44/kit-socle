import { describe, expect, it } from 'vitest';
import { identifiantsDupliques } from './doublons';

describe('identifiantsDupliques', () => {
  it('ne signale rien pour une liste vide ou des identifiants distincts', () => {
    expect(identifiantsDupliques([], String)).toEqual([]);
    expect(identifiantsDupliques(['ticket:ANO-099', 'cas:ANO-099'], String)).toEqual([]);
  });

  it('signale chaque doublon une seule fois sans modifier les objets', () => {
    const objets = [
      { id: 'ticket:ANO-099', titre: 'Premier' },
      { id: 'ticket:ANO-099', titre: 'Second' },
      { id: 'ticket:ANO-100', titre: 'Autre' },
      { id: 'ticket:ANO-099', titre: 'Troisième' },
    ];
    const avant = structuredClone(objets);
    expect(identifiantsDupliques(objets, (objet) => objet.id)).toEqual(['ticket:ANO-099']);
    expect(objets).toEqual(avant);
  });
});
