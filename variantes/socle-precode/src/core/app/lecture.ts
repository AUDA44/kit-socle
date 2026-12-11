import { useMemo } from 'react';
import { useSessionOptionnelle } from '@core/auth/ui/contexte';
import type { EtatLecture } from '@core/registry';
import { memoiser, recordsDe, useApp, type EtatApp } from '@core/store';

/** Lecture publiée aux compteurs du menu, recalculée seulement quand les données, les listes du projet ou la date changent. */
export const selectionnerLecture = memoiser(
  (e: EtatApp): [EtatApp['donnees'], EtatApp['projet'], EtatApp['ui'], EtatApp['session']] => [e.donnees, e.projet, e.ui, e.session],
  (donnees, projet, ui, session): EtatLecture => ({
    records: (nom) => recordsDe({ donnees }, nom),
    listes: projet.listes,
    personneCouranteId: session.personneId,
    aujourdhui: ui.aujourdhui,
  }),
);

/**
 * Lecture publiée avec le rôle du compte connecté (`roleCourant`, absent hors session) : menus (compteurs, entrées montrées
 * selon le profil) et recherche Ctrl+K des modules qui appliquent un périmètre.
 */
export function useLecture(): EtatLecture {
  const lecture = useApp(selectionnerLecture);
  const role = useSessionOptionnelle()?.role ?? null;
  return useMemo(() => ({ ...lecture, roleCourant: role }), [lecture, role]);
}
