/**
 * Session ouverte auprès d'un service distant (variantes V2 serveur et V3 Supabase). Absente en V1 (dossier
 * partagé) et en démonstration : la connexion est alors vérifiée localement (empreintes de `users.json`).
 * Quand elle est présente, c'est le service distant qui vérifie le mot de passe et protège les données.
 */
export interface SessionDistante {
  /** Ouvre la session ; `false` si l'identifiant ou le mot de passe est refusé. */
  ouvrir(login: string, motDePasse: string): Promise<boolean>;
  /** Ferme la session (déconnexion). */
  fermer(): Promise<void>;
  /** Vrai si une session est ouverte (après rechargement de la page compris). */
  ouverte(): boolean;
  /** Mot de passe géré par le service (V3) : vérifie l'actuel et enregistre le nouveau ; lève une erreur si refusé. */
  changerMotDePasse?(login: string, actuel: string, nouveau: string): Promise<void>;
  /**
   * Création du premier administrateur quand le compte existe déjà dans le service (V3 : Supabase Auth) : la session est
   * ouverte avant d'écrire le fichier des comptes. `false` si le service refuse l'identifiant ou le mot de passe.
   */
  preparerInstallation?(login: string, motDePasse: string): Promise<boolean>;
}
