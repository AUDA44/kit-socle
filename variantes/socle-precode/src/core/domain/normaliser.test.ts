import { describe, expect, it } from 'vitest';
import {
  cleNom,
  decouperPersonnes,
  initiales,
  memeTexte,
  nettoyerEspaces,
  normaliser,
  normaliserModule,
  rapprocherPersonne,
  rapprocherPersonneParIdentite,
  rapprocherPersonnes,
  sansAccents,
  separerNomPrenom,
  slugifier,
  trouverLibelle,
} from './normaliser';

const annuaire = [
  { id: 'p_camille1', nom: 'Roy', prenom: 'Camille', alias: [], email: 'camille.roy@exemple.fr' },
  { id: 'p_lucas001', nom: 'Dubois', prenom: 'Lucas', alias: [] },
  { id: 'p_hugo0001', nom: 'Martin', prenom: 'Hugo', alias: [] },
  { id: 'p_theo0001', nom: 'Girard', prenom: 'Théo', alias: [] },
  { id: 'p_ines0001', nom: 'Benali', prenom: 'Inès', alias: [] },
  { id: 'p_victor01', nom: 'Bernard', prenom: 'Victor', alias: ['Victor B', 'VB'] },
  { id: 'p_jp000001', nom: 'Lefèvre-Durand', prenom: 'Jean-Pierre', alias: [] },
  { id: 'p_hugo0002', nom: 'Petit', prenom: 'Hugo', alias: [] },
];

describe('normaliser', () => {
  it('retire accents, casse et espaces parasites', () => {
    expect(normaliser('  Évolution   Données\u00a0de test ')).toBe('evolution donnees de test');
    expect(normaliser('CŒUR')).toBe('coeur');
    expect(normaliser(null)).toBe('');
    expect(normaliser(undefined)).toBe('');
    expect(nettoyerEspaces('\t a \n  b ')).toBe('a b');
    expect(sansAccents('Corrigé À revérifier')).toBe('Corrige A reverifier');
    expect(memeTexte('À revérifier', 'a REVERIFIER ')).toBe(true);
    expect(memeTexte('Corrigé', 'Corrige')).toBe(true);
    expect(memeTexte('Fermé', 'Rejeté')).toBe(false);
  });

  it('slugifier', () => {
    expect(slugifier('  Préparation & Paramétrage ')).toBe('preparation-parametrage');
    expect(slugifier('***')).toBe('');
  });

  it('trouverLibelle renvoie le libellé de référence', () => {
    expect(trouverLibelle('majeur ', ['Bloquant', 'Majeur'])).toBe('Majeur');
    expect(trouverLibelle('evolution', ['Évolution'])).toBe('Évolution');
    expect(trouverLibelle('', ['Majeur'])).toBeNull();
    expect(trouverLibelle('Autre chose', ['Majeur'])).toBeNull();
  });

  it('normaliserModule via libellé ou alias', () => {
    const modules = [
      { libelle: 'RP 33', alias: ['RP33'] },
      { libelle: 'Paie', alias: [] },
    ];
    expect(normaliserModule('rp33', modules)).toBe('RP 33');
    expect(normaliserModule(' RP  33', modules)).toBe('RP 33');
    expect(normaliserModule('RP-33', modules)).toBe('RP 33');
    expect(normaliserModule('PAIE', modules)).toBe('Paie');
    expect(normaliserModule('Inconnu', modules)).toBeNull();
    expect(normaliserModule(null, modules)).toBeNull();
  });
});

describe('decouperPersonnes', () => {
  it('découpe sur & / ; et « et »', () => {
    expect(decouperPersonnes('Camille & Lucas / Hugo; Théo et Inès')).toEqual(['Camille', 'Lucas', 'Hugo', 'Théo', 'Inès']);
  });

  it('découpe aussi sur , + et retour à la ligne', () => {
    expect(decouperPersonnes('Hugo M., Camille R.+Lucas\nNora')).toEqual(['Hugo M.', 'Camille R.', 'Lucas', 'Nora']);
  });

  it('ne coupe pas les noms contenant « et » ni les noms composés', () => {
    expect(decouperPersonnes('Annette Etienne / Jean-Pierre')).toEqual(['Annette Etienne', 'Jean-Pierre']);
    expect(decouperPersonnes('Théo ET Inès')).toEqual(['Théo', 'Inès']);
  });

  it('espaces parasites, vides et doublons', () => {
    expect(decouperPersonnes('  ROY   Camille  ;; ; roy camille / ')).toEqual(['ROY Camille']);
    expect(decouperPersonnes('')).toEqual([]);
    expect(decouperPersonnes(null)).toEqual([]);
    expect(decouperPersonnes(' / & ')).toEqual([]);
  });
});

describe('rapprocherPersonne', () => {
  it('« NOM Prénom » avec espaces parasites', () => {
    expect(rapprocherPersonne(' ROY Camille', annuaire)?.id).toBe('p_camille1');
    expect(rapprocherPersonne('roy  camille ', annuaire)?.id).toBe('p_camille1');
  });

  describe('rapprocherPersonneParIdentite', () => {
    it('reconnaît les noms inversés, les identifiants stables et soumet les abréviations à confirmation', () => {
      expect(rapprocherPersonneParIdentite('ROY   camille', null, annuaire)).toMatchObject({
        statut: 'correspondance',
        personne: { id: 'p_camille1' },
      });
      expect(rapprocherPersonneParIdentite('p_camille1', null, annuaire)).toMatchObject({
        statut: 'correspondance',
        par: 'id',
        personne: { id: 'p_camille1' },
      });
      expect(rapprocherPersonne('p_camille1', annuaire)?.id).toBe('p_camille1');
      const autreId = { ...annuaire[0]!, id: 'P_CAMILLE1', prenom: 'Autre' };
      expect(rapprocherPersonneParIdentite('P_CAMILLE1', null, [...annuaire, autreId])).toMatchObject({
        statut: 'correspondance',
        par: 'id',
        personne: { id: 'P_CAMILLE1' },
      });
      expect(rapprocherPersonneParIdentite('p_camille1', 'autre@exemple.fr', annuaire).statut).toBe('divergence');
      expect(rapprocherPersonneParIdentite('Lucas', null, annuaire).statut).toBe('ambigu');
      expect(rapprocherPersonneParIdentite('Camille R.', null, annuaire).statut).toBe('ambigu');
    });
    it('privilégie un e-mail unique lorsque le nom ou alias le confirme', () => {
      expect(rapprocherPersonneParIdentite('Camille Roy', ' CAMILLE.ROY@EXEMPLE.FR ', annuaire)).toMatchObject({
        statut: 'correspondance',
        par: 'email',
        personne: { id: 'p_camille1' },
      });
      expect(rapprocherPersonneParIdentite('VB', null, annuaire)).toMatchObject({
        statut: 'correspondance',
        par: 'nom',
        personne: { id: 'p_victor01' },
      });
    });

    it('demande un arbitrage plutôt que de fusionner un e-mail et un nom divergents', () => {
      expect(rapprocherPersonneParIdentite('Hugo Martin', 'camille.roy@exemple.fr', annuaire)).toMatchObject({
        statut: 'divergence',
        candidats: [{ id: 'p_camille1' }, { id: 'p_hugo0001' }],
      });
      expect(rapprocherPersonneParIdentite('Camille Roy', 'autre@exemple.fr', annuaire)).toMatchObject({
        statut: 'divergence',
        candidats: [{ id: 'p_camille1' }],
      });
    });

    it('ne rapproche un homonyme ou un e-mail dupliqué que si le nom complet tranche', () => {
      const doublonEmail = [annuaire[0]!, { ...annuaire[1]!, email: 'camille.roy@exemple.fr' }];
      expect(rapprocherPersonneParIdentite('Camille Roy', 'camille.roy@exemple.fr', doublonEmail)).toMatchObject({
        statut: 'correspondance',
        par: 'nom',
        emailAmbigu: true,
        personne: { id: 'p_camille1' },
      });
      const homonyme = rapprocherPersonneParIdentite('Hugo', null, annuaire);
      expect(homonyme.statut).toBe('ambigu');
      if (homonyme.statut !== 'ambigu') throw new Error('Le nom « Hugo » devrait être ambigu.');
      expect(homonyme.candidats.map((personne) => personne.id)).toEqual(['p_hugo0001', 'p_hugo0002']);
    });
  });

  it('« Prénom Nom » sans accents', () => {
    expect(rapprocherPersonne('Theo Girard', annuaire)?.id).toBe('p_theo0001');
    expect(rapprocherPersonne('INES BENALI', annuaire)?.id).toBe('p_ines0001');
  });

  it('forme abrégée « Prénom N. »', () => {
    expect(rapprocherPersonne('Hugo M.', annuaire)?.id).toBe('p_hugo0001');
    expect(rapprocherPersonne('Camille R.', annuaire)?.id).toBe('p_camille1');
    expect(rapprocherPersonne('C. Roy', annuaire)?.id).toBe('p_camille1');
    expect(rapprocherPersonne('Hugo P', annuaire)?.id).toBe('p_hugo0002');
  });

  it('alias et e-mail', () => {
    expect(rapprocherPersonne('victor b', annuaire)?.id).toBe('p_victor01');
    expect(rapprocherPersonne('VB', annuaire)?.id).toBe('p_victor01');
    expect(rapprocherPersonne('Camille.Roy@exemple.fr', annuaire)?.id).toBe('p_camille1');
  });

  it('noms composés avec ou sans tiret', () => {
    expect(rapprocherPersonne('jean pierre lefevre durand', annuaire)?.id).toBe('p_jp000001');
    expect(rapprocherPersonne('LEFÈVRE-DURAND Jean-Pierre', annuaire)?.id).toBe('p_jp000001');
  });

  it('prénom seul si unique, sinon ambigu', () => {
    expect(rapprocherPersonne('Lucas', annuaire)?.id).toBe('p_lucas001');
    expect(rapprocherPersonne('Hugo', annuaire)).toBeNull();
    expect(rapprocherPersonne('PETIT', annuaire)?.id).toBe('p_hugo0002');
  });

  it('inconnu ou vide', () => {
    expect(rapprocherPersonne('xxxx', annuaire)).toBeNull();
    expect(rapprocherPersonne('DRH', annuaire)).toBeNull();
    expect(rapprocherPersonne('   ', annuaire)).toBeNull();
    expect(rapprocherPersonne('Camille', [])).toBeNull();
  });

  it('rapprocherPersonnes sépare ids et noms libres', () => {
    expect(rapprocherPersonnes('Camille R. / Hugo M. + DRH & xxxx; roy camille', annuaire)).toEqual({
      ids: ['p_camille1', 'p_hugo0001'],
      libres: ['DRH', 'xxxx'],
    });
  });

  it('cleNom', () => {
    expect(cleNom(" O'Neil-Smith  J. ")).toBe('o neil smith j');
  });
});

describe('noms', () => {
  it('initiales', () => {
    expect(initiales('Camille', 'Roy')).toBe('CR');
    expect(initiales(' élodie', 'ÉTIENNE')).toBe('EE');
    expect(initiales('', 'Roy')).toBe('R');
  });

  it('separerNomPrenom', () => {
    expect(separerNomPrenom(' ROY   Camille ')).toEqual({ nom: 'ROY', prenom: 'Camille' });
    expect(separerNomPrenom('LEFÈVRE DURAND Jean-Pierre')).toEqual({ nom: 'LEFÈVRE DURAND', prenom: 'Jean-Pierre' });
    expect(separerNomPrenom('Camille Roy')).toEqual({ prenom: 'Camille', nom: 'Roy' });
    expect(separerNomPrenom('DRH')).toEqual({ prenom: '', nom: 'DRH' });
    expect(separerNomPrenom('  ')).toEqual({ prenom: '', nom: '' });
  });
});
