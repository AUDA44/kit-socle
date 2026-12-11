import { describe, expect, it, vi } from 'vitest';
import { creerBus } from './bus';

declare module './bus' {
  interface EventMap {
    'test/ping': { n: number };
  }
}

describe('bus d’événements', () => {
  it('notifie les abonnés dans l’ordre et permet de se désabonner', () => {
    const bus = creerBus();
    const recus: string[] = [];
    const arret = bus.abonner('test/ping', ({ n }) => recus.push(`a${n}`));
    bus.abonner('test/ping', ({ n }) => recus.push(`b${n}`));
    bus.publier('test/ping', { n: 1 });
    arret();
    bus.publier('test/ping', { n: 2 });
    expect(recus).toEqual(['a1', 'b1', 'b2']);
  });

  it('isole l’erreur d’un abonné', () => {
    const surErreur = vi.fn();
    const bus = creerBus(surErreur);
    const recu = vi.fn();
    bus.abonner('test/ping', () => {
      throw new Error('boum');
    });
    bus.abonner('test/ping', recu);
    bus.publier('test/ping', { n: 3 });
    expect(recu).toHaveBeenCalledWith({ n: 3 });
    expect(surErreur).toHaveBeenCalledWith(expect.any(Error), 'test/ping');
  });

  it('publier sans abonné ne fait rien', () => {
    expect(() => creerBus().publier('test/ping', { n: 0 })).not.toThrow();
  });
});
