import { describe, expect, it } from 'vitest';
import { deProjet, motProjet, problemesParametres } from './parametres';

const BASE = {
  roles: [
    { code: 'admin', libelle: 'Administrateur' },
    { code: 'lecteur', libelle: 'Lecteur' },
  ],
  roleParDefaut: 'lecteur',
  anciensCodes: { equipe: 'lecteur' },
  sections: ['Accueil', 'Métier', 'Données'],
  mot: { singulier: 'espace', pluriel: 'espaces', feminin: false },
};

describe('paramètres de l’application', () => {
  it('les paramètres livrés par le kit sont cohérents', () => {
    expect(problemesParametres()).toEqual([]);
  });

  it('mot du projet : singulier, pluriel, majuscule, élision', () => {
    expect(motProjet({ pluriel: true, majuscule: true }, BASE.mot)).toBe('Espaces');
    expect(deProjet(BASE.mot)).toBe('d’espace');
    expect(deProjet({ singulier: 'projet', pluriel: 'projets', feminin: false })).toBe('de projet');
  });

  it('refuse des paramètres incohérents, avec un message par problème', () => {
    expect(problemesParametres(BASE)).toEqual([]);
    const p = problemesParametres({
      ...BASE,
      roles: [
        { code: 'Lecteur', libelle: ' ' },
        { code: 'x', libelle: 'X' },
        { code: 'x', libelle: 'X bis' },
      ],
      roleParDefaut: 'inconnu',
      anciensCodes: { x: 'admin' },
      sections: ['Métier', 'Métier'],
      mot: { singulier: '', pluriel: 'p', feminin: false },
    });
    expect(p).toEqual(
      expect.arrayContaining([
        'le rôle « admin » est obligatoire',
        expect.stringContaining('code de rôle invalide : « Lecteur »'),
        'rôle « Lecteur » sans libellé',
        'rôle en double : « x »',
        'rôle par défaut inconnu : « inconnu »',
        'ancien code « x » encore utilisé comme rôle',
        'ancien code « x » relu vers un rôle inconnu : « admin »',
        'section de menu « Accueil » obligatoire (utilisée par le socle)',
        'section de menu en double : « Métier »',
        'MOT_PROJET : singulier et pluriel obligatoires',
      ]),
    );
  });
});
