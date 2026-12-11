import { describe, expect, it } from 'vitest';
import type { Personne } from '@core/annuaire/domain/types';
import { emailDejaUtilise, personneHistoriqueCorrespondante, personnesParEmail } from './profils';

const personne = (id: string, prenom: string, nom: string, email: string | null, alias: string[] = []): Personne => ({
  id,
  nom,
  prenom,
  initiales: `${prenom[0]}${nom[0]}`,
  couleur: '#4F46E5',
  societe: null,
  fonction: null,
  entite: null,
  email,
  alias,
});

describe('profils : cas limites', () => {
  const annuaire = [personne('p_1', 'Hugo', 'Martin', 'h.martin@exemple.fr', ['H. Martin']), personne('p_2', 'Léa', 'Roy', null)];

  it('compte sans personne liée ou lien introuvable : aucune personne historique', () => {
    expect(personneHistoriqueCorrespondante({ nom: 'Hugo Martin', personneId: null }, annuaire)).toBeNull();
    expect(personneHistoriqueCorrespondante({ nom: 'Hugo Martin', personneId: 'p_absent' }, annuaire)).toBeNull();
  });

  it('reconnaît le nom inversé et un alias', () => {
    expect(personneHistoriqueCorrespondante({ nom: 'Martin Hugo', personneId: 'p_1' }, annuaire)?.id).toBe('p_1');
    expect(personneHistoriqueCorrespondante({ nom: 'H. Martin', personneId: 'p_1' }, annuaire)?.id).toBe('p_1');
  });

  it('e-mail vide : aucune personne et jamais « déjà utilisé »', () => {
    expect(personnesParEmail(null, annuaire)).toEqual([]);
    expect(personnesParEmail('  ', annuaire)).toEqual([]);
    expect(emailDejaUtilise(null, null, 'DEMO-2026', [], annuaire)).toBe(false);
  });
});
