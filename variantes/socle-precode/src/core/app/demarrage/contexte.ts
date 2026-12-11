import { createContext, useContext } from 'react';
import type { StorageAdapter } from '@core/storage/adapter';
import type { SessionDistante } from '@core/storage/sessionDistante';

export interface ContexteStockage {
  adapter: StorageAdapter;
  /** Nom du dossier ouvert (ou « Démonstration »). */
  nom: string;
  mode: 'dossier' | 'demo';
  /** Quitte la démonstration et revient à l'accès au dossier partagé. */
  quitterDemo: () => void;
  /** Revient à l'écran « Choisir le dossier de l’application ». */
  changerDossier: () => void;
  /** Session auprès du serveur (V2) ou de Supabase (V3) ; absente en V1 et en démonstration. */
  session?: SessionDistante;
}

export const ContexteStockageReact = createContext<ContexteStockage | null>(null);

/** Adaptateur de stockage ouvert au démarrage (dossier partagé ou mémoire en démo). */
export function useStockage(): ContexteStockage {
  const contexte = useContext(ContexteStockageReact);
  if (!contexte) throw new Error('useStockage doit être utilisé sous <Demarrage>.');
  return contexte;
}
