import { describe, expect, it } from 'vitest';
import { projetSchema } from '@core/domain/schemas';
import { fichierProjetSchema } from '../data/schema';
import { collectionVide, fichierProjetInitial, listeDuProjet, listesDuFichier, optionsProjetParDefaut } from './projet';

describe('projet.json', () => {
  it('fichier initial valide et sans liste', () => {
    const p = fichierProjetInitial('2026-10-20T06:00:00.000Z', 'systeme');
    expect(p).toMatchObject({ collection: 'projet', version: 0, listes: {}, parametres: { modelesImport: {} } });
    expect(fichierProjetSchema.safeParse(p).success).toBe(true);
  });

  it('collection vide', () => {
    expect(collectionVide('personnes', '2026-10-20T06:00:00.000Z', 'systeme')).toEqual({
      collection: 'personnes',
      schema: 1,
      version: 0,
      updatedAt: '2026-10-20T06:00:00.000Z',
      updatedBy: 'systeme',
      records: [],
    });
  });

  it('lit un ancien fichier sans perdre ses champs et sans listes', () => {
    const ancien = {
      ...fichierProjetInitial('2026-10-20T06:00:00.000Z', 'systeme'),
      listes: undefined,
      referentiels: { severites: ['Majeur'] },
      parametres: { urlBaseCaptures: null },
    };
    const r = fichierProjetSchema.safeParse(ancien);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.listes).toEqual({});
    expect(r.data.parametres.modelesImport).toEqual({});
    expect((r.data as unknown as { referentiels: unknown }).referentiels).toEqual({ severites: ['Majeur'] });
  });

  it('refuse une liste qui n’est pas un tableau de textes', () => {
    const p = { ...fichierProjetInitial('2026-10-20T06:00:00.000Z', 'systeme'), listes: { categories: 'Matériel' } };
    expect(fichierProjetSchema.safeParse(p).success).toBe(false);
  });
});

describe('listes du projet', () => {
  it('renvoie la liste définie, nettoyée, sinon la valeur par défaut', () => {
    const listes = { categories: [' Matériel ', 'Logiciel', '', 'Matériel'], vide: ['  '] };
    expect(listeDuProjet(listes, 'categories', ['Autre'])).toEqual(['Matériel', 'Logiciel']);
    expect(listeDuProjet(listes, 'vide', ['Autre'])).toEqual(['Autre']);
    expect(listeDuProjet(listes, 'absente', ['Autre'])).toEqual(['Autre']);
    expect(listeDuProjet(listes, 'absente')).toEqual([]);
    expect(listesDuFichier(null)).toEqual({});
  });
});

describe('options du projet', () => {
  it('options par défaut valides', () => {
    const options = optionsProjetParDefaut();
    expect(options).toEqual({ pentecoteChomee: true, alsaceMoselle: false, copieSecondaire: null });
    expect(projetSchema.safeParse({ code: 'DEMO-2026', nom: 'Démo', dossier: 'projets/DEMO-2026', actif: true, options }).success).toBe(
      true,
    );
  });
});
