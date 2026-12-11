import { DROIT_APPARENCE } from '@core/themes';

/** Onglets de l'écran d'administration (`#/admin/<onglet>`). */
export const ONGLETS_ADMIN = ['utilisateurs', 'annuaire', 'projets', 'donnees', 'rgpd', 'apparence'] as const;
export type OngletAdmin = (typeof ONGLETS_ADMIN)[number];

/** Droit requis par un onglet en plus du droit d'accès à l'administration. */
export const DROIT_ONGLET: Partial<Record<OngletAdmin, string>> = { apparence: DROIT_APPARENCE };

/** Onglets affichés au compte connecté : ceux sans droit particulier, plus ceux dont il détient le droit. */
export function ongletsVisibles(detient: (droit: string) => boolean): OngletAdmin[] {
  return ONGLETS_ADMIN.filter((o) => {
    const droit = DROIT_ONGLET[o];
    return !droit || detient(droit);
  });
}

export function estOngletAdmin(valeur: string | undefined): valeur is OngletAdmin {
  return ONGLETS_ADMIN.some((o) => o === valeur);
}
