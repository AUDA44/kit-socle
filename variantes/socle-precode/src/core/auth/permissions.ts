/**
 * Permissions (SPEC §8) : matrice construite à partir des droits déclarés par le socle et les modules,
 * appliquée par projet selon le rôle du compte connecté, avec l'exception « ses objets » (droits marqués `proprietaire`).
 */
import type { Role, Utilisateur } from '@core/domain/types';
import { registreActif, type Registre } from '@core/registry';
import { ROLES_SANS_DROIT_DE_RESPONSABLE, roleSur } from './domain/comptes';

export type MatriceDroits = ReadonlyMap<string, ReadonlySet<Role>>;

export function matriceDroits(registre: Registre = registreActif()): MatriceDroits {
  return new Map(registre.droits.map((d) => [d.id, new Set(d.roles)]));
}

/** Vrai si le rôle détient le droit ; un droit non déclaré (module inactif) est refusé. */
export function roleAutorise(role: Role, droit: string, registre: Registre = registreActif()): boolean {
  return registre.droits.some((d) => d.id === droit && d.roles.includes(role));
}

/** Compte vu par les permissions (champs de `_admin/users.json`). */
export type CompteAutorise = Pick<Utilisateur, 'actif' | 'roles' | 'personneId' | 'profilsProjet'>;

/** Objet visé par une action : personnes concernées (responsable d'un dossier, demandeur d'une demande…). */
export interface CibleDroit {
  personnes: readonly (string | null | undefined)[];
}

/**
 * Vrai si le compte peut exercer `droit` sur le projet `codeProjet` (éventuellement sur `cible`).
 * Sans rôle sur le projet ou compte inactif : rien n'est permis. Un droit marqué `proprietaire` reste permis
 * à la personne liée au compte sur les objets qui la concernent (sauf pour un lecteur, en lecture seule).
 */
export function peut(
  utilisateur: CompteAutorise | null,
  codeProjet: string,
  droit: string,
  cible?: CibleDroit,
  registre: Registre = registreActif(),
): boolean {
  if (!utilisateur) return false;
  const role = roleSur(utilisateur, codeProjet);
  if (!role) return false;
  const definition = registre.droits.find((d) => d.id === droit);
  if (!definition) return false;
  if (definition.roles.includes(role)) return true;
  const profilsProjet = utilisateur.profilsProjet ?? {};
  const personneId = Object.keys(profilsProjet).length > 0 ? (profilsProjet[codeProjet]?.personneId ?? null) : utilisateur.personneId;
  return (
    definition.proprietaire === true &&
    !ROLES_SANS_DROIT_DE_RESPONSABLE.includes(role) &&
    cible !== undefined &&
    personneId !== null &&
    cible.personnes.includes(personneId)
  );
}

/** Droit requis par une route (`undefined` : route libre ou inconnue). */
export function droitDeRoute(nomRoute: string, registre: Registre = registreActif()): string | undefined {
  return registre.routes.find((r) => r.nom === nomRoute)?.droit;
}

/** Vrai si le compte peut afficher l'écran de cette route sur le projet. */
export function routeAutorisee(
  utilisateur: CompteAutorise | null,
  codeProjet: string,
  nomRoute: string,
  registre: Registre = registreActif(),
): boolean {
  const droit = droitDeRoute(nomRoute, registre);
  return droit === undefined || peut(utilisateur, codeProjet, droit, undefined, registre);
}
