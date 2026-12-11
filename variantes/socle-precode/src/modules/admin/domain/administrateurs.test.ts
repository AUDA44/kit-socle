import { describe, expect, it } from 'vitest';
import type { Utilisateur } from '@core/domain/types';
import { projetsSansAdministrateur } from './administrateurs';

function compte(login: string, roles: Record<string, 'admin' | 'lecteur'>, actif = true): Utilisateur {
  return {
    login,
    personneId: null,
    nom: login,
    actif,
    hash: 'hash',
    sel: 'sel',
    iterations: 1,
    doitChangerMotDePasse: false,
    roles,
    derniereConnexion: null,
  };
}

describe('projetsSansAdministrateur', () => {
  it('autorise plusieurs administrateurs dans le même projet', () => {
    const avant = [compte('admin1', { P1: 'admin' }), compte('admin2', { P1: 'admin' })];
    expect(projetsSansAdministrateur(avant, [avant[1]!], ['P1'])).toEqual([]);
  });

  it('refuse le retrait du dernier administrateur actif d’un projet', () => {
    const avant = [compte('admin', { P1: 'admin' }), compte('lecteur', { P1: 'lecteur' })];
    expect(projetsSansAdministrateur(avant, [avant[1]!], ['P1'])).toEqual(['P1']);
  });

  it('prend en compte les rôles généraux et l’inactivité', () => {
    const avant = [compte('admin', { '*': 'admin' }), compte('autre', { P1: 'admin' }, false)];
    expect(projetsSansAdministrateur(avant, [compte('admin', { '*': 'lecteur' }), avant[1]!], ['P1', 'P2'])).toEqual(['P1', 'P2']);
  });

  it('ne crée pas de nouvelle obligation pour un projet qui n’avait aucun administrateur', () => {
    expect(projetsSansAdministrateur([], [], ['P1'])).toEqual([]);
  });
});
