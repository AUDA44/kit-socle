import type { Projet, Role, Utilisateur } from '@core/domain/types';
import { projetsSansAdministrateur } from './administrateurs';

export type ActionComptes = { type: 'role'; role: Role } | { type: 'activer' | 'desactiver' | 'retirer' | 'supprimer' };
export type ProjetCompte = Pick<Projet, 'code' | 'nom' | 'actif'>;

export function projetsDuCompte(compte: Utilisateur, projets: readonly ProjetCompte[]): string[] {
  return [
    ...new Set([
      ...projets.filter((p) => compte.roles[p.code] ?? compte.roles['*']).map((p) => p.code),
      ...Object.keys(compte.roles).filter((code) => code !== '*'),
    ]),
  ];
}

export function retirerProjet(compte: Utilisateur, projet: string, projets: readonly ProjetCompte[]): Utilisateur {
  const roles = { ...compte.roles };
  if (roles['*']) {
    for (const p of projets) if (p.code !== projet && !roles[p.code]) roles[p.code] = roles['*'];
    delete roles['*'];
  }
  delete roles[projet];
  const profilsProjet = { ...compte.profilsProjet };
  if (!Object.keys(profilsProjet).length && compte.personneId) {
    for (const p of projets)
      if (p.code !== projet && roles[p.code]) {
        profilsProjet[p.code] = { personneId: compte.personneId, email: null };
      }
  }
  delete profilsProjet[projet];
  return { ...compte, roles, profilsProjet, personneId: null };
}

export function appliquerActionComptes(
  comptes: readonly Utilisateur[],
  projets: readonly ProjetCompte[],
  acteur: string,
  projet: string,
  logins: readonly string[],
  action: ActionComptes,
): Utilisateur[] {
  const admin = comptes.find((c) => c.login === acteur && c.actif);
  if (!admin || (admin.roles[projet] ?? admin.roles['*']) !== 'admin')
    throw new Error('Un administrateur actif du projet doit effectuer cette action.');
  if (logins.length === 0) throw new Error('Sélectionnez au moins un utilisateur.');
  for (const login of logins) {
    const compte = comptes.find((c) => c.login === login);
    if (!compte) throw new Error(`Le compte ${login} n’existe plus. Rechargez la sélection.`);
    if (login === acteur && action.type !== 'activer')
      throw new Error('Votre propre compte est protégé dans les actions groupées et la suppression.');
    const global = action.type === 'supprimer' || action.type === 'desactiver' || action.type === 'activer';
    const codes = global ? projetsDuCompte(compte, projets) : [projet];
    if (global && compte.roles['*'] && admin.roles['*'] !== 'admin') {
      throw new Error(`Le compte ${login} dispose d’un accès global. Un administrateur global doit confirmer cette action.`);
    }
    if (codes.some((code) => (admin.roles[code] ?? admin.roles['*']) !== 'admin')) {
      throw new Error(`Vous devez être administrateur de tous les projets concernés par le compte ${login}.`);
    }
  }
  const selection = new Set(logins);
  const apres = comptes.flatMap((c) => {
    if (!selection.has(c.login)) return [c];
    switch (action.type) {
      case 'supprimer':
        return [];
      case 'role':
        return [{ ...c, roles: { ...c.roles, [projet]: action.role } }];
      case 'retirer':
        return [retirerProjet(c, projet, projets)];
      case 'activer':
        return [{ ...c, actif: true }];
      case 'desactiver':
        return [{ ...c, actif: false }];
    }
  });
  const sansAdmin = projetsSansAdministrateur(
    comptes,
    apres,
    projets.map((p) => p.code),
  );
  if (sansAdmin.length) throw new Error(`Le dernier administrateur actif doit être conservé : ${sansAdmin.join(', ')}.`);
  return apres;
}

/** Une purge ne retire jamais un administrateur, même inactif ou administrateur d'un autre projet. */
export function comptesPurgeables(comptes: readonly Utilisateur[], acteur: string, projet: string): string[] {
  return comptes
    .filter((c) => c.login !== acteur && !Object.values(c.roles).includes('admin') && (c.roles[projet] ?? c.roles['*']))
    .map((c) => c.login);
}

export function personnesReferencees(valeurs: readonly unknown[], ids: ReadonlySet<string>): Set<string> {
  const trouves = new Set<string>();
  const visiter = (valeur: unknown): void => {
    if (typeof valeur === 'string') {
      if (ids.has(valeur)) trouves.add(valeur);
    } else if (Array.isArray(valeur)) valeur.forEach(visiter);
    else if (valeur !== null && typeof valeur === 'object') Object.values(valeur).forEach(visiter);
  };
  valeurs.forEach(visiter);
  return trouves;
}
