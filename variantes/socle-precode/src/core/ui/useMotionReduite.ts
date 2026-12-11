import { useSyncExternalStore } from 'react';

function abonner(notifier: () => void): () => void {
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  media?.addEventListener('change', notifier);
  window.addEventListener('socle:effets-theme', notifier);
  return () => {
    media?.removeEventListener('change', notifier);
    window.removeEventListener('socle:effets-theme', notifier);
  };
}

/** La préférence système prévaut toujours, même si les animations personnelles sont autorisées. */
export function useMotionReduite(): boolean {
  return useSyncExternalStore(
    abonner,
    () =>
      document.documentElement.dataset.animations === 'false' || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
    () => true,
  );
}
