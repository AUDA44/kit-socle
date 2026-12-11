import { describe, expect, it } from 'vitest';
import type { Personne } from '@core/annuaire/domain/types';
import type { Utilisateur } from '@core/domain/types';
import {
  emailDejaUtilise,
  emailDeProfil,
  personneCorrespondantParEmail,
  personneHistoriqueCorrespondante,
  personnesParEmail,
  profilVide,
} from './profils';

const personne: Personne = {
  id: 'p_12345678',
  nom: 'Roy',
  prenom: 'Camille',
  initiales: 'CR',
  couleur: '#4F46E5',
  societe: null,
  fonction: null,
  entite: 'ESS',
  email: 'camille.roy@exemple.fr',
  alias: [],
};

const compte = (login: string, modification: Partial<Utilisateur> = {}): Utilisateur => ({
  login,
  personneId: null,
  nom: login,
  actif: true,
  hash: 'hash',
  sel: 'sel',
  iterations: 1,
  doitChangerMotDePasse: false,
  roles: { P1: 'lecteur' },
  derniereConnexion: null,
  ...modification,
});

describe('profils utilisateurs', () => {
  it('fournit un profil vide explicite', () => {
    expect(profilVide()).toEqual({ personneId: null, email: null });
  });

  it('relit l’adresse d’un compte historique depuis la personne liée', () => {
    expect(emailDeProfil(compte('ancien', { nom: 'Camille Roy', personneId: personne.id }), 'P1', [personne])).toBe(
      'camille.roy@exemple.fr',
    );
    expect(personneHistoriqueCorrespondante(compte('ancien', { nom: 'ROY camille', personneId: personne.id }), [personne])).toEqual(
      personne,
    );
  });

  it('ne reprend pas un identifiant historique si le nom ne correspond pas dans le projet', () => {
    const autreAnnuaire = [{ ...personne, prenom: 'Autre', id: personne.id }];
    expect(personneHistoriqueCorrespondante(compte('ancien', { personneId: personne.id }), autreAnnuaire)).toBeNull();
    expect(emailDeProfil(compte('ancien', { personneId: personne.id }), 'P2', autreAnnuaire)).toBeNull();
  });

  it('ne rapproche par e-mail qu’une personne unique et laisse les homonymes à arbitrer', () => {
    expect(personneCorrespondantParEmail('CAMILLE.ROY@EXEMPLE.FR', [personne])).toEqual(personne);
    expect(personnesParEmail(personne.email, [personne, { ...personne, id: 'p_87654321' }])).toHaveLength(2);
    expect(personneCorrespondantParEmail(personne.email, [personne, { ...personne, id: 'p_87654321' }])).toBeNull();
  });

  it('détecte les e-mails en doublon sans accents ni casse et ignore le compte courant', () => {
    const utilisateurs = [compte('un', { profilsProjet: { P1: { ...profilVide(), email: 'Camille@exemple.fr' } } })];
    expect(emailDejaUtilise('camille@EXEMPLE.fr', 'deux', 'P1', utilisateurs, [])).toBe(true);
    expect(emailDejaUtilise('camille@EXEMPLE.fr', 'un', 'P1', utilisateurs, [])).toBe(false);
    expect(emailDejaUtilise('camille@EXEMPLE.fr', 'deux', 'P2', utilisateurs, [])).toBe(false);
  });

  it('détecte un e-mail hérité de l’annuaire', () => {
    const utilisateurs = [compte('ancien', { nom: 'Camille Roy', personneId: personne.id })];
    expect(emailDejaUtilise('CAMILLE.ROY@EXEMPLE.FR', 'nouveau', 'P1', utilisateurs, [personne])).toBe(true);
  });
});
