import { useSyncExternalStore } from 'react';

function abonner(notifier: () => void): () => void {
  document.addEventListener('visibilitychange', notifier);
  return () => document.removeEventListener('visibilitychange', notifier);
}

/** Vrai tant que l'onglet est affiché (faux onglet masqué) : permet de suspendre les animations. */
export function useOngletVisible(): boolean {
  return useSyncExternalStore(
    abonner,
    () => document.visibilityState !== 'hidden',
    () => true,
  );
}
