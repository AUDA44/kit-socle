import { describe, expect, it } from 'vitest';
import { personneDeUtilisateur } from './profilsUtilisateur';

describe('personneDeUtilisateur', () => {
  it('conserve le lien historique des comptes sans profils projet', () => {
    expect(personneDeUtilisateur({ personneId: 'P-1' }, 'PROJET')).toBe('P-1');
  });

  it('isole les liens de personne par projet', () => {
    const utilisateur = {
      personneId: 'P-HISTORIQUE',
      profilsProjet: {
        P1: { personneId: 'P-1', email: null },
        P2: { personneId: 'P-2', email: null },
      },
    };
    expect(personneDeUtilisateur(utilisateur, 'P1')).toBe('P-1');
    expect(personneDeUtilisateur(utilisateur, 'P2')).toBe('P-2');
    expect(personneDeUtilisateur(utilisateur, 'P3')).toBeNull();
  });
});
