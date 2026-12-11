/**
 * Choix D7 du cadrage (sobriété numérique) : `true` = mode sobre par défaut pour toute l'application
 * (sans halos ni décors animés, surfaces opaques). Doit correspondre à `package.json` « sobriete.mode »
 * (« sobre » ou « standard ») : `npm run conformite -- --verifier` (dans check:lot) contrôle l'accord des deux.
 * L'administrateur peut toujours changer ces réglages dans Administration › Apparence.
 */
export const MODE_SOBRE_PAR_DEFAUT: boolean = false;

/** Réglages appliqués par le mode sobre (bouton « Mode sobre » de l'écran Apparence, S12 et S16). */
export const REGLAGES_SOBRES = { decor: false, transparenceReduite: true } as const;

/** Vrai si les paramètres d'apparence correspondent au mode sobre. */
export function estModeSobre(p: { decor: boolean; transparenceReduite: boolean }): boolean {
  return p.decor === REGLAGES_SOBRES.decor && p.transparenceReduite === REGLAGES_SOBRES.transparenceReduite;
}
