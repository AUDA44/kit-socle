import { useSyncExternalStore } from 'react';
import { REQUETE_BUREAU } from './seuils';

function abonner(notifier: () => void): () => void {
  const media = window.matchMedia?.(REQUETE_BUREAU);
  media?.addEventListener('change', notifier);
  return () => media?.removeEventListener('change', notifier);
}

/**
 * Écran d'au moins `SEUIL_BUREAU_PX` de large (menu latéral) ; faux sur téléphone et tablette (en-tête et tiroir). Sans
 * `matchMedia` (tests unitaires) : écran large, comme avant la v24.2.
 */
export function useEcranLarge(): boolean {
  return useSyncExternalStore(
    abonner,
    () => window.matchMedia?.(REQUETE_BUREAU).matches ?? true,
    () => true,
  );
}
