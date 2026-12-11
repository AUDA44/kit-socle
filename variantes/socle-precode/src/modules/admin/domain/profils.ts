import { cleNom, normaliser } from '@core/domain/normaliser';
import type { ProfilUtilisateur, Utilisateur } from '@core/domain/types';
import type { Personne } from '@core/annuaire/domain/types';

export function personneHistoriqueCorrespondante(
  utilisateur: Pick<Utilisateur, 'nom' | 'personneId'>,
  annuaire: readonly Personne[],
): Personne | null {
  if (!utilisateur.personneId) return null;
  const liees = annuaire.filter((personne) => personne.id === utilisateur.personneId);
  if (liees.length !== 1) return null;
  const nomCompte = cleNom(utilisateur.nom);
  const correspondantes = annuaire.filter(
    (personne) =>
      cleNom(`${personne.prenom} ${personne.nom}`) === nomCompte ||
      cleNom(`${personne.nom} ${personne.prenom}`) === nomCompte ||
      personne.alias.some((alias) => cleNom(alias) === nomCompte),
  );
  return correspondantes.length === 1 && correspondantes[0]?.id === utilisateur.personneId ? correspondantes[0] : null;
}

export function personnesParEmail(email: string | null, annuaire: readonly Personne[]): Personne[] {
  const cle = normaliser(email);
  if (!cle) return [];
  return annuaire.filter((personne) => normaliser(personne.email) === cle);
}

export function personneCorrespondantParEmail(email: string | null, annuaire: readonly Personne[]): Personne | null {
  const correspondances = personnesParEmail(email, annuaire);
  return correspondances.length === 1 ? (correspondances[0] ?? null) : null;
}

export function emailDeProfil(
  utilisateur: Pick<Utilisateur, 'nom' | 'personneId' | 'profilsProjet'>,
  codeProjet: string,
  annuaire: readonly Personne[],
): string | null {
  const profil = utilisateur.profilsProjet?.[codeProjet];
  if (profil) return profil.email;
  if (Object.keys(utilisateur.profilsProjet ?? {}).length > 0) return null;
  return personneHistoriqueCorrespondante(utilisateur, annuaire)?.email ?? null;
}

export function emailDejaUtilise(
  email: string | null,
  loginCourant: string | null,
  codeProjet: string,
  utilisateurs: readonly Utilisateur[],
  annuaire: readonly Personne[],
): boolean {
  const cle = normaliser(email);
  if (!cle) return false;
  return utilisateurs.some(
    (utilisateur) => utilisateur.login !== loginCourant && normaliser(emailDeProfil(utilisateur, codeProjet, annuaire)) === cle,
  );
}

export function profilVide(): ProfilUtilisateur {
  return { personneId: null, email: null };
}

export function profilPourProjet(utilisateur: Utilisateur, codeProjet: string, annuaire: readonly Personne[]): ProfilUtilisateur {
  const profils = utilisateur.profilsProjet ?? {};
  const profil = profils[codeProjet];
  if (profil) return profil;
  const personne = Object.keys(profils).length === 0 ? personneHistoriqueCorrespondante(utilisateur, annuaire) : null;
  return { ...profilVide(), personneId: personne?.id ?? null, email: personne?.email ?? null };
}
