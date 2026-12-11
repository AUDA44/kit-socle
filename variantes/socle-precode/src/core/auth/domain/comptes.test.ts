import { describe, expect, it } from 'vitest';
import type { Role } from '@core/domain/types';
import {
  erreurLogin,
  erreurMotDePasse,
  erreursNouveauMotDePasse,
  erreursPremierAdministrateur,
  normaliserLogin,
  projetsAccessibles,
  roleSur,
  voitDonneesProjet,
} from './comptes';
import {
  ATTENTE_MS,
  attenteRestante,
  ECHECS_MAX,
  enregistrerEchec,
  enregistrerReussite,
  messageAttente,
  TENTATIVES_INITIALES,
  type EtatTentatives,
} from './tentatives';

describe('roleSur', () => {
  it('le rôle propre au projet prime sur « * »', () => {
    const u = { actif: true, roles: { '*': 'lecteur' as const, 'DEMO-2026': 'gestionnaire' as const } };
    expect(roleSur(u, 'DEMO-2026')).toBe('gestionnaire');
    expect(roleSur(u, 'AUTRE')).toBe('lecteur');
  });
  it('sans rôle ou compte inactif : aucun rôle', () => {
    expect(roleSur({ actif: true, roles: { 'DEMO-2026': 'contributeur' } }, 'AUTRE')).toBeNull();
    expect(roleSur({ actif: false, roles: { '*': 'admin' } }, 'DEMO-2026')).toBeNull();
  });
});

describe('voitDonneesProjet (v22.2)', () => {
  const compte = (roles: Record<string, Role>) => ({ actif: true, roles });
  it('le rôle Qualité ne lit pas les données d’un projet ; un rôle propre au projet l’emporte', () => {
    expect(voitDonneesProjet(compte({ '*': 'qualite' }), 'ALPHA')).toBe(false);
    expect(voitDonneesProjet(compte({ ALPHA: 'qualite' }), 'ALPHA')).toBe(false);
    expect(voitDonneesProjet(compte({ '*': 'qualite', ALPHA: 'contributeur' }), 'ALPHA')).toBe(true);
    expect(voitDonneesProjet(compte({ '*': 'lecteur' }), 'ALPHA')).toBe(true);
    expect(voitDonneesProjet(compte({ '*': 'admin' }), 'ALPHA')).toBe(true);
    expect(voitDonneesProjet(compte({ BETA: 'contributeur' }), 'ALPHA')).toBe(false);
    expect(voitDonneesProjet({ actif: false, roles: { '*': 'admin' } }, 'ALPHA')).toBe(false);
    expect(voitDonneesProjet(compte({ '*': 'admin', ALPHA: 'qualite' }), 'ALPHA')).toBe(true);
    expect(voitDonneesProjet(compte({ BETA: 'contributeur' }), 'constructor')).toBe(false);
  });
});

describe('projetsAccessibles', () => {
  const projets = [
    { code: 'A', actif: true },
    { code: 'B', actif: false },
    { code: 'C', actif: true },
  ];
  it('projets actifs où le compte a un rôle, dans l’ordre du fichier', () => {
    expect(projetsAccessibles({ actif: true, roles: { '*': 'lecteur' } }, projets).map((p) => p.code)).toEqual(['A', 'C']);
    expect(projetsAccessibles({ actif: true, roles: { C: 'contributeur', B: 'admin' } }, projets).map((p) => p.code)).toEqual(['C']);
    expect(projetsAccessibles({ actif: false, roles: { '*': 'admin' } }, projets)).toEqual([]);
  });
});

describe('identifiants', () => {
  it('normalise et valide', () => {
    expect(normaliserLogin('  Hugo.Martin ')).toBe('hugo.martin');
    expect(erreurLogin('hugo.martin')).toBeNull();
    expect(erreurLogin('h_m-2')).toBeNull();
    expect(erreurLogin('')).toMatch(/obligatoire/);
    expect(erreurLogin('.hugo')).toMatch(/Lettres/);
    expect(erreurLogin('hélène')).toMatch(/Lettres/);
    expect(erreurLogin('a'.repeat(65))).toMatch(/trop long/);
  });
});

describe('politique des mots de passe', () => {
  it('8 caractères, une lettre et un chiffre', () => {
    expect(erreurMotDePasse('abc12')).toMatch(/au moins 8/);
    expect(erreurMotDePasse('abcdefgh')).toMatch(/une lettre et un chiffre/);
    expect(erreurMotDePasse('12345678')).toMatch(/une lettre et un chiffre/);
    expect(erreurMotDePasse('demo2026')).toBeNull();
    expect(erreurMotDePasse('Été 2026!')).toBeNull();
  });
  it('nouveau mot de passe : confirmation et différence avec l’actuel', () => {
    expect(erreursNouveauMotDePasse({ nouveau: 'Secret2026', confirmation: 'Secret2026' })).toEqual({});
    expect(erreursNouveauMotDePasse({ nouveau: 'Secret2026', confirmation: 'Secret2027' }).confirmation).toMatch(/ne correspondent pas/);
    expect(erreursNouveauMotDePasse({ nouveau: 'Kp7-Rq2-Lw9', confirmation: 'Kp7-Rq2-Lw9', actuel: 'Kp7-Rq2-Lw9' }).nouveau).toMatch(
      /différent/,
    );
  });
  it('premier administrateur : tous les champs', () => {
    expect(erreursPremierAdministrateur({ nom: ' ', login: 'x y', motDePasse: 'court', confirmation: '' })).toEqual({
      nom: expect.stringMatching(/obligatoire/),
      login: expect.stringMatching(/Lettres/),
      motDePasse: expect.stringMatching(/au moins 8/),
      confirmation: expect.stringMatching(/ne correspondent pas/),
    });
    expect(
      erreursPremierAdministrateur({
        nom: 'Claire Dubois',
        login: ' Claire.Dubois ',
        motDePasse: 'Secret2026',
        confirmation: 'Secret2026',
      }),
    ).toEqual({});
    expect(
      erreursPremierAdministrateur({ nom: 'Admin', login: ' Admin.Reel ', motDePasse: 'Secret2026', confirmation: 'Secret2026' }).login,
    ).toMatch(/réservé/);
  });
});

describe('limitation des essais', () => {
  const echouer = (etat: EtatTentatives, n: number, t: number) => {
    let e = etat;
    for (let i = 0; i < n; i++) e = enregistrerEchec(e, t);
    return e;
  };

  it('5 échecs consécutifs imposent 30 s d’attente', () => {
    expect(ECHECS_MAX).toBe(5);
    expect(ATTENTE_MS).toBe(30_000);
    const quatre = echouer(TENTATIVES_INITIALES, 4, 1000);
    expect(attenteRestante(quatre, 1000)).toBe(0);
    const cinq = enregistrerEchec(quatre, 1000);
    expect(attenteRestante(cinq, 1000)).toBe(30_000);
    expect(attenteRestante(cinq, 21_000)).toBe(10_000);
    expect(attenteRestante(cinq, 31_000)).toBe(0);
  });

  it('après l’attente, le compteur repart de zéro', () => {
    const bloque = echouer(TENTATIVES_INITIALES, 5, 0);
    const apres = enregistrerEchec(bloque, 40_000);
    expect(apres).toEqual({ echecs: 1, bloqueJusqua: null });
    expect(attenteRestante(echouer(apres, 3, 40_000), 40_000)).toBe(0);
  });

  it('une réussite remet à zéro', () => {
    expect(enregistrerReussite()).toEqual(TENTATIVES_INITIALES);
  });

  it('message arrondi à la seconde supérieure', () => {
    expect(messageAttente(30_000)).toBe('Trop d’essais infructueux : réessayez dans 30 s.');
    expect(messageAttente(1)).toBe('Trop d’essais infructueux : réessayez dans 1 s.');
  });
});
