import type { Utilisateur } from '@core/domain/types';

function estAdministrateurPour(utilisateur: Utilisateur, codeProjet: string): boolean {
  return utilisateur.actif && (utilisateur.roles[codeProjet] ?? utilisateur.roles['*']) === 'admin';
}

/**
 * Projets actifs qui ont un administrateur avant la modification mais n'en auraient plus après.
 * À appeler dans le mutateur du dépôt pour contrôler la version relue sous verrou.
 */
export function projetsSansAdministrateur(
  avant: readonly Utilisateur[],
  apres: readonly Utilisateur[],
  codesProjetsActifs: readonly string[],
): string[] {
  return codesProjetsActifs.filter(
    (code) =>
      avant.some((utilisateur) => estAdministrateurPour(utilisateur, code)) &&
      !apres.some((utilisateur) => estAdministrateurPour(utilisateur, code)),
  );
}
