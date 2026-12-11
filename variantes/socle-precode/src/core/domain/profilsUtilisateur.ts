import type { Utilisateur } from './types';

/** Identifiant de personne propre au projet, avec repli historique uniquement sans profils projet. */
export function personneDeUtilisateur(utilisateur: Pick<Utilisateur, 'personneId' | 'profilsProjet'>, codeProjet: string): string | null {
  const profils = utilisateur.profilsProjet ?? {};
  if (Object.keys(profils).length === 0) return utilisateur.personneId;
  return profils[codeProjet]?.personneId ?? null;
}
