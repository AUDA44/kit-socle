import { nettoyerEspaces } from './normaliser';
import { optionsProjetParDefaut } from '@core/projet/domain/projet';
import type { Projet } from './types';

/** Saisie du premier projet (assistant d'initialisation, création d'un projet). */
export interface SaisieProjet {
  code: string;
  nom: string;
}

export type ErreursSaisieProjet = Partial<Record<keyof SaisieProjet, string>>;

export type ResultatSaisieProjet = { ok: true; projet: SaisieProjet } | { ok: false; erreurs: ErreursSaisieProjet };

export const LONGUEUR_MAX_CODE_PROJET = 30;
export const LONGUEUR_MAX_NOM_PROJET = 120;

// Noms de fichiers réservés par Windows : le code devient le nom du sous-dossier du projet.
const NOMS_RESERVES = /^(CON|PRN|AUX|NUL|COM\d|LPT\d)$/;

/** Code saisi → code canonique (majuscules, espaces remplacés par `-`). */
export function normaliserCodeProjet(saisie: string): string {
  return nettoyerEspaces(saisie).toUpperCase().replace(/\s+/g, '-');
}

/**
 * Valide la saisie d'un projet : code = nom du sous-dossier (`DEMO-2026`), lettres, chiffres, `-` et `_` ;
 * nom libre non vide. `existants` : codes déjà utilisés (comparés sans casse).
 */
export function validerSaisieProjet(saisie: SaisieProjet, existants: readonly string[] = []): ResultatSaisieProjet {
  const code = normaliserCodeProjet(saisie.code);
  const nom = nettoyerEspaces(saisie.nom);
  const erreurs: ErreursSaisieProjet = {};
  if (code === '') erreurs.code = 'Le code du projet est obligatoire.';
  else if (code.length < 2 || code.length > LONGUEUR_MAX_CODE_PROJET)
    erreurs.code = `Le code doit compter de 2 à ${LONGUEUR_MAX_CODE_PROJET} caractères.`;
  else if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code))
    erreurs.code = 'Le code ne peut contenir que des lettres sans accent, des chiffres, « - » et « _ ».';
  else if (NOMS_RESERVES.test(code)) erreurs.code = `« ${code} » est un nom réservé par Windows.`;
  else if (existants.some((e) => e.toUpperCase() === code)) erreurs.code = `Le projet ${code} existe déjà.`;
  if (nom === '') erreurs.nom = 'Le nom du projet est obligatoire.';
  else if (nom.length > LONGUEUR_MAX_NOM_PROJET) erreurs.nom = `${LONGUEUR_MAX_NOM_PROJET} caractères au plus.`;
  return Object.keys(erreurs).length > 0 ? { ok: false, erreurs } : { ok: true, projet: { code, nom } };
}

/** Dossier d'un projet, relatif à la racine l’application (D05). */
export function dossierProjet(code: string): string {
  return `projets/${code}`;
}

/** Nouveau projet actif avec les options par défaut. */
export function nouveauProjet(saisie: SaisieProjet): Projet {
  return {
    code: saisie.code,
    nom: saisie.nom,
    dossier: dossierProjet(saisie.code),
    actif: true,
    options: optionsProjetParDefaut(),
  };
}
