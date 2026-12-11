import type { ReactNode } from 'react';
import type { CibleDroit } from '../permissions';
import { usePeut } from './contexte';

export interface AutoriseProps {
  droit: string;
  cible?: CibleDroit;
  /** Rendu à la place des enfants sans le droit (rien par défaut : l'action est masquée). */
  sinon?: ReactNode;
  children: ReactNode;
}

/** Affiche une action d'écriture seulement si le compte connecté détient le droit sur le projet courant. */
export function Autorise({ droit, cible, sinon = null, children }: AutoriseProps) {
  return <>{usePeut(droit, cible) ? children : sinon}</>;
}
