import { describe, expect, it } from 'vitest';
import type { Personne } from '@core/annuaire/domain/types';
import type { Utilisateur } from '@core/domain/types';
import { profilPourProjet, profilVide } from './profils';
import { appliquerRattachements, proposerComptesPersonne, proposerRattachement } from './rattachements';

const personne: Personne = {
  id: 'p_12345678',
  prenom: 'Léa',
  nom: 'Durand',
  email: 'lea@exemple.fr',
  alias: ['Léa Martin'],
  initiales: 'LD',
  couleur: '#4F46E5',
  societe: null,
  fonction: null,
  entite: null,
};
const compte: Utilisateur = {
  login: 'lea',
  nom: ' LEA   DURAND ',
  personneId: null,
  actif: true,
  roles: { P1: 'lecteur' },
  hash: 'hash',
  sel: 'sel',
  iterations: 1,
  doitChangerMotDePasse: false,
  derniereConnexion: null,
};
const annuaire = [personne];
const demande = [{ compte, personneId: personne.id }];

describe('suggestions et rattachements après import', () => {
  it('propose le compte avant création, y compris un nom inversé et un compte d’un autre projet', () => {
    const autreProjet = { ...compte, nom: 'DURAND lea', roles: { P2: 'contributeur' as const } };
    expect(proposerComptesPersonne(personne, 'P1', [autreProjet]).compte).toEqual(autreProjet);
    expect(proposerComptesPersonne(personne, 'P1', [autreProjet, { ...autreProjet, login: 'homonyme' }]).compte).toBeNull();
    const divergent = { ...autreProjet, profilsProjet: { P1: { ...profilVide(), email: 'autre@exemple.fr' } } };
    expect(proposerComptesPersonne(personne, 'P1', [divergent])).toEqual({ compte: null, candidats: [divergent] });
    expect(proposerComptesPersonne(personne, 'P1', [{ ...compte, nom: 'Léa' }]).candidats).toEqual([]);
    const homonyme = { ...personne, id: 'p_autre', email: 'autre@exemple.fr' };
    const dejaLie = { ...compte, profilsProjet: { P1: { ...profilVide(), personneId: homonyme.id } } };
    expect(proposerComptesPersonne(personne, 'P1', [dejaLie], [personne, homonyme]).candidats).toEqual([]);
  });
  it('propose un nom complet ou alias normalisé, sans modifier le compte', () => {
    expect(proposerRattachement(compte, 'P1', annuaire).personne).toEqual(personne);
    expect(proposerRattachement({ ...compte, nom: 'Léa Martin' }, 'P1', annuaire).personne).toEqual(personne);
    expect(compte.personneId).toBeNull();
    expect(proposerRattachement({ ...compte, nom: 'Léa' }, 'P1', annuaire).personne).toBeNull();
  });

  it('propose un e-mail unique, refuse les divergences et homonymes', () => {
    const avecEmail = { ...compte, profilsProjet: { P1: { ...profilVide(), email: 'LEA@EXEMPLE.FR' } } };
    expect(proposerRattachement(avecEmail, 'P1', annuaire).message).toContain('E-mail unique');
    expect(proposerRattachement({ ...avecEmail, nom: 'Autre Personne' }, 'P1', annuaire).personne).toBeNull();
    expect(proposerRattachement(compte, 'P1', [...annuaire, { ...personne, id: 'p_87654321' }]).personne).toBeNull();
    expect(proposerRattachement(avecEmail, 'P1', [...annuaire, { ...personne, id: 'p_87654321', nom: 'Autre' }]).personne).toBeNull();
  });

  it('conserve les profils existants et ne les transfère pas vers un autre projet', () => {
    const lie = { ...compte, profilsProjet: { P1: { ...profilVide(), personneId: personne.id } } };
    expect(proposerRattachement(lie, 'P1', annuaire).personne).toBeNull();
    expect(profilPourProjet(lie, 'P2', annuaire).personneId).toBeNull();
    expect(profilPourProjet({ ...compte, personneId: personne.id }, 'P1', annuaire).personneId).toBe(personne.id);
  });

  it('confirme sans modifier les rôles, secrets, autres projets ou champs propres aux modules', () => {
    const avant = {
      ...compte,
      profilsProjet: { P1: { ...profilVide(), champModule: 'conservé' }, P2: { ...profilVide(), personneId: 'p_ailleurs' } },
    };
    const [apres] = appliquerRattachements([avant], 'P1', annuaire, [{ compte: avant, personneId: personne.id }]);
    expect(apres).toEqual({
      ...avant,
      personneId: personne.id,
      profilsProjet: { ...avant.profilsProjet, P1: { ...avant.profilsProjet.P1, personneId: personne.id, email: personne.email } },
    });
    expect(avant.profilsProjet.P1.personneId).toBeNull();
  });

  it('refuse toute écriture si le compte a changé ou disparu', () => {
    expect(() => appliquerRattachements([{ ...compte, nom: 'Renommée' }], 'P1', annuaire, demande)).toThrow('a changé');
    expect(() => appliquerRattachements([], 'P1', annuaire, demande)).toThrow('a changé');
  });

  it('refuse un lien existant, une personne disparue, un compte sans accès et un lot vide', () => {
    const lie = { ...compte, profilsProjet: { P1: { ...profilVide(), personneId: personne.id } } };
    expect(() => appliquerRattachements([lie], 'P1', annuaire, [{ compte: lie, personneId: personne.id }])).toThrow('déjà rattaché');
    expect(() => appliquerRattachements([compte], 'P1', [], demande)).toThrow('n’existe plus');
    expect(() => appliquerRattachements([compte], 'P2', annuaire, demande)).toThrow('n’a pas accès');
    expect(() => appliquerRattachements([compte], 'P1', annuaire, [])).toThrow('au moins');
  });

  it('refuse les doublons de compte, de personne et d’e-mail dans tout le lot', () => {
    const autre = { ...compte, login: 'autre' };
    expect(() => appliquerRattachements([compte], 'P1', annuaire, [...demande, ...demande])).toThrow('plusieurs fois');
    expect(() => appliquerRattachements([compte, autre], 'P1', annuaire, [...demande, { compte: autre, personneId: personne.id }])).toThrow(
      'déjà associé',
    );
    const lie = { ...autre, profilsProjet: { P1: { ...profilVide(), personneId: personne.id } } };
    expect(() => appliquerRattachements([compte, lie], 'P1', annuaire, demande)).toThrow('déjà associé');
    const emailUtilise = { ...autre, profilsProjet: { P1: { ...profilVide(), email: personne.email } } };
    expect(() => appliquerRattachements([compte, emailUtilise], 'P1', annuaire, demande)).toThrow('déjà utilisé');
  });
});
