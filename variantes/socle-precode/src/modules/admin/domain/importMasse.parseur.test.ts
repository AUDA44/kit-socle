import { describe, expect, it } from 'vitest';
import { parserTableauUtilisateurs } from './importMasse';
import { estOngletAdmin, ONGLETS_ADMIN, ongletsVisibles } from './onglets';

describe('import en masse : lecture du tableau collé ou du fichier CSV', () => {
  it('détecte le point-virgule, gère guillemets doublés, séparateur entre guillemets et fins de ligne Windows', () => {
    const t = parserTableauUtilisateurs('﻿Nom;Login\r\n"Martin; Hugo";"h.""martin"""\r\n\r\nDurand;c.durand');
    expect(t.separateur).toBe(';');
    expect(t.entetes).toEqual(['Nom', 'Login']);
    expect(t.lignes).toEqual([
      { numero: 2, cellules: ['Martin; Hugo', 'h."martin"'] },
      { numero: 3, cellules: ['Durand', 'c.durand'] },
    ]);
  });

  it('détecte la tabulation (copier-coller depuis Excel) et complète les cellules manquantes', () => {
    const t = parserTableauUtilisateurs('Nom\tLogin\tRôle\nMartin\th.martin\n');
    expect(t.separateur).toBe('\t');
    expect(t.lignes[0]?.cellules).toEqual(['Martin', 'h.martin', '']);
  });

  it('détecte la virgule ; une virgule entre guillemets dans l’en-tête ne compte pas', () => {
    const t = parserTableauUtilisateurs('"Nom, prénom",Login\rMartin,h.martin');
    expect(t.separateur).toBe(',');
    expect(t.entetes).toEqual(['Nom, prénom', 'Login']);
  });

  it('refuse un guillemet non fermé et un tableau sans personne', () => {
    expect(() => parserTableauUtilisateurs('Nom;Login\n"Martin;h.martin')).toThrow('guillemet non fermé');
    expect(() => parserTableauUtilisateurs('Nom;Login\n')).toThrow('au moins une personne');
    expect(() => parserTableauUtilisateurs('')).toThrow('au moins une personne');
  });
});

describe('onglets de l’administration', () => {
  it('les onglets sans droit particulier sont visibles ; Apparence demande « admin.apparence »', () => {
    expect(ongletsVisibles(() => false)).toEqual(ONGLETS_ADMIN.filter((o) => o !== 'apparence'));
    expect(ongletsVisibles(() => true)).toEqual([...ONGLETS_ADMIN]);
    expect(estOngletAdmin('utilisateurs')).toBe(true);
    expect(estOngletAdmin('inconnu')).toBe(false);
    expect(estOngletAdmin(undefined)).toBe(false);
  });
});
