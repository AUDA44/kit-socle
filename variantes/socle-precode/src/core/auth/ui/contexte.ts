import { createContext, useContext } from 'react';
import type { Projet, Role, Utilisateur } from '@core/domain/types';
import { peut, type CibleDroit } from '../permissions';

export interface ContexteSession {
  utilisateur: Utilisateur;
  /** Projets actifs où le compte a un rôle (sélecteur de projet). */
  projets: readonly Projet[];
  /** Projet courant (toujours l'un de `projets`). */
  projet: Projet;
  /** Rôle du compte sur le projet courant. */
  role: Role;
  choisirProjet: (code: string) => void;
  deconnecter: () => void;
  /** Change le mot de passe du compte connecté (après vérification de l'actuel). */
  changerMotDePasse: (actuel: string, nouveau: string) => Promise<void>;
  /**
   * Vérifie le mot de passe du compte connecté (confirmation d'une action sensible). V2 et V3 : par le service,
   * qui seul connaît l'empreinte ; V1 : localement.
   */
  verifierMotDePasse?: (motDePasse: string) => Promise<boolean>;
}

export const ContexteSessionReact = createContext<ContexteSession | null>(null);

/** Session du compte connecté ; `null` hors de la porte de connexion (tests d'écrans isolés). */
export function useSessionOptionnelle(): ContexteSession | null {
  return useContext(ContexteSessionReact);
}

export function useSession(): ContexteSession {
  const s = useContext(ContexteSessionReact);
  if (!s) throw new Error('useSession doit être utilisé une fois connecté (sous <PorteSession>)');
  return s;
}

/**
 * Vrai si le compte connecté détient `droit` sur le projet courant (et sur `cible`, pour l'exception
 * « ses objets »). Hors session : faux.
 */
export function usePeut(droit: string, cible?: CibleDroit): boolean {
  const s = useContext(ContexteSessionReact);
  return s ? peut(s.utilisateur, s.projet.code, droit, cible) : false;
}
