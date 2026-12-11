/**
 * Annuler / rétablir dans l'interface : toast « Annuler » après chaque modification annulable,
 * Ctrl+Z / Ctrl+Y (raccourcis globaux) et messages de résultat.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { annuler, retablir, surEnregistrement } from '@core/store';
import { useToast } from '@core/ui';
import { messageErreur } from './DepotProvider';

export interface CommandesAnnulation {
  annuler: () => Promise<void>;
  retablir: () => Promise<void>;
}

/** Branche le toast « Annuler » sur la pile d'annulation ; renvoie les commandes Ctrl+Z / Ctrl+Y. */
export function useAnnulation(): CommandesAnnulation {
  const { afficher } = useToast();

  const executer = useCallback(
    async (sens: 'annuler' | 'retablir') => {
      try {
        const entree = sens === 'annuler' ? await annuler() : await retablir();
        if (entree) {
          afficher({ ton: 'info', message: `${sens === 'annuler' ? 'Annulé' : 'Rétabli'} : ${entree.libelle}` });
        } else {
          afficher({ ton: 'info', message: sens === 'annuler' ? 'Rien à annuler.' : 'Rien à rétablir.', duree: 3000 });
        }
      } catch (e) {
        afficher({ ton: 'erreur', message: messageErreur(e) });
      }
    },
    [afficher],
  );

  useEffect(
    () =>
      surEnregistrement((entree) => {
        afficher({ ton: 'succes', message: entree.libelle, annuler: () => void executer('annuler') });
      }),
    [afficher, executer],
  );

  return useMemo(() => ({ annuler: () => executer('annuler'), retablir: () => executer('retablir') }), [executer]);
}
