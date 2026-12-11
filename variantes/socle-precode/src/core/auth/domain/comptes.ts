/**
 * Règles pures des comptes : rôle d'un utilisateur sur un projet, projets accessibles, identifiants,
 * politique des mots de passe, saisie du premier administrateur.
 */
import type { Projet, Role, Utilisateur } from '@core/domain/types';
import { ROLE_PAR_DEFAUT as ROLE_PAR_DEFAUT_APPLICATION, ROLES_APPLICATION, type DefinitionRole } from '@/parametres';
import { erreurLogin, normaliserLogin } from '@core/domain/normaliser';

export { erreurLogin, normaliserLogin } from '@core/domain/normaliser';

/** Rôles de l'application, dans l'ordre de `src/parametres.ts`. */
export const ROLES: readonly Role[] = ROLES_APPLICATION.map((r) => r.code);

/** Libellés affichés des rôles (`src/parametres.ts`). */
export const LIBELLES_ROLES: Readonly<Record<Role, string>> = Object.fromEntries(
  ROLES_APPLICATION.map((r) => [r.code, r.libelle]),
) as Record<Role, string>;

/** Rôle donné quand rien n'est précisé (import de comptes). */
export const ROLE_PAR_DEFAUT: Role = ROLE_PAR_DEFAUT_APPLICATION;

const avecDrapeau = (cle: 'gereLesDonnees' | 'voitAdministration'): readonly Role[] =>
  ROLES_APPLICATION.filter((r: DefinitionRole) => r.code === 'admin' || r[cle] === true).map((r) => r.code);
/** Rôles qui forcent un verrou, restaurent une copie et modifient les listes de valeurs. */
export const ROLES_GESTION_DONNEES: readonly Role[] = avecDrapeau('gereLesDonnees');
/** Rôles qui voient l'écran Administration en lecture. */
export const ROLES_ADMINISTRATION: readonly Role[] = avecDrapeau('voitAdministration');
/** Rôles sans droit de responsable : ne modifient jamais un objet au seul titre de la personne liée au compte. */
export const ROLES_SANS_DROIT_DE_RESPONSABLE: readonly Role[] = ROLES_APPLICATION.filter(
  (r: DefinitionRole) => r.sansDroitDeResponsable === true,
).map((r) => r.code);

/** Clé de `roles` valant pour tous les projets. */
export const TOUS_PROJETS = '*';
export const LOGIN_ADMIN_SECOURS = 'admin.reel';

type CompteRoles = Pick<Utilisateur, 'actif' | 'roles'>;

/** Rôle sur un projet : le rôle propre au projet prime sur `*` ; un compte inactif n'a aucun rôle. */
export function roleSur(utilisateur: CompteRoles, codeProjet: string): Role | null {
  if (!utilisateur.actif) return null;
  // Clé propre seulement : un code projet comme « constructor » ne doit pas lire une propriété héritée de l'objet.
  return (
    (Object.hasOwn(utilisateur.roles, codeProjet) ? utilisateur.roles[codeProjet] : undefined) ?? utilisateur.roles[TOUS_PROJETS] ?? null
  );
}

/** Rôle Qualité (module Qualité) : valide les critères qualité, ne lit ni n'écrit les données des projets (v22.2). */
export const ROLE_QUALITE = 'qualite';

/**
 * Vrai si le compte lit les données du projet (moindre privilège, v22.2) : un rôle sur le projet autre que « qualite ».
 * Un rôle propre au projet l'emporte sur le rôle global, comme pour `roleSur`. Mêmes règles que le serveur (V2) et la base (V3).
 */
export function voitDonneesProjet(utilisateur: CompteRoles, codeProjet: string): boolean {
  // L'administrateur de tous les projets lit tout, comme côté serveur et base.
  if (utilisateur.actif && utilisateur.roles[TOUS_PROJETS] === 'admin') return true;
  const role = roleSur(utilisateur, codeProjet);
  return role !== null && role !== ROLE_QUALITE;
}

/** Projets actifs où l'utilisateur a un rôle (sélecteur de projet, SPEC §0.5), dans l'ordre de `projets.json`. */
export function projetsAccessibles<P extends Pick<Projet, 'code' | 'actif'>>(utilisateur: CompteRoles, projets: readonly P[]): P[] {
  return projets.filter((p) => p.actif && roleSur(utilisateur, p.code) !== null);
}

export const LONGUEUR_MIN_MOT_DE_PASSE = 8;

/** Politique des mots de passe : 8 caractères au moins, au moins une lettre et un chiffre. */
export function erreurMotDePasse(motDePasse: string): string | null {
  if (motDePasse.length < LONGUEUR_MIN_MOT_DE_PASSE) {
    return `Le mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`;
  }
  if (!/\p{L}/u.test(motDePasse) || !/\p{N}/u.test(motDePasse)) {
    return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  }
  return null;
}

export interface SaisieNouveauMotDePasse {
  nouveau: string;
  confirmation: string;
  /** Mot de passe actuel (temporaire ou non), que le nouveau ne doit pas répéter. */
  actuel?: string;
}

export interface ErreursNouveauMotDePasse {
  nouveau?: string;
  confirmation?: string;
}

export function erreursNouveauMotDePasse(saisie: SaisieNouveauMotDePasse): ErreursNouveauMotDePasse {
  const erreurs: ErreursNouveauMotDePasse = {};
  const politique = erreurMotDePasse(saisie.nouveau);
  if (politique) erreurs.nouveau = politique;
  else if (saisie.actuel !== undefined && saisie.nouveau === saisie.actuel) {
    erreurs.nouveau = 'Le nouveau mot de passe doit être différent de l’actuel.';
  }
  if (saisie.confirmation !== saisie.nouveau) erreurs.confirmation = 'Les deux mots de passe ne correspondent pas.';
  return erreurs;
}

export interface SaisiePremierAdministrateur {
  nom: string;
  login: string;
  motDePasse: string;
  confirmation: string;
}

export type ErreursPremierAdministrateur = Partial<Record<keyof SaisiePremierAdministrateur, string>>;

export function erreursPremierAdministrateur(saisie: SaisiePremierAdministrateur): ErreursPremierAdministrateur {
  const erreurs: ErreursPremierAdministrateur = {};
  if (!saisie.nom.trim()) erreurs.nom = 'Le nom est obligatoire.';
  const loginNormalise = normaliserLogin(saisie.login);
  const login = erreurLogin(loginNormalise);
  if (login) erreurs.login = login;
  else if (loginNormalise === LOGIN_ADMIN_SECOURS) erreurs.login = 'Cet identifiant est réservé au compte administrateur de secours.';
  const mdp = erreursNouveauMotDePasse({ nouveau: saisie.motDePasse, confirmation: saisie.confirmation });
  if (mdp.nouveau) erreurs.motDePasse = mdp.nouveau;
  if (mdp.confirmation) erreurs.confirmation = mdp.confirmation;
  return erreurs;
}

export const MESSAGE_ECHEC_CONNEXION = 'Identifiant ou mot de passe incorrect.';
