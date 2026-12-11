import { createContext, useContext, type RefObject } from 'react';

export interface ContexteShell {
  /** Fil de l'en-tête : « projet · date ». */
  fil: string;
  presentation: boolean;
  basculerPresentation: () => void;
  /** Champ de recherche de la page courante (focalisé par `/`). */
  refRecherche: RefObject<HTMLInputElement>;
}

export const ContexteShellReact = createContext<ContexteShell | null>(null);

export function useShell(): ContexteShell {
  const c = useContext(ContexteShellReact);
  if (!c) throw new Error('useShell doit être utilisé dans la coquille de l’application');
  return c;
}
