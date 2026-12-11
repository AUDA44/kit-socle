import type { Transition, TargetAndTransition, Variants } from 'framer-motion';
import { useMotionReduite } from '@core/ui/useMotionReduite';

/** Courbe d'accélération commune (identique à `--ease-out` du thème). */
export const COURBE_SORTIE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Déplacement (px) des entrées et sorties : volontairement discret. */
export const DEPLACEMENT = 8;

/** Ressort par défaut : vif, sans rebond marqué. */
export const ressort: Transition = { type: 'spring', stiffness: 380, damping: 30, mass: 0.8 };

/** Ressort plus doux (panneaux, tiroirs). */
export const ressortDoux: Transition = { type: 'spring', stiffness: 220, damping: 26, mass: 1 };

/** Trio `initial` / `animate` / `exit` à étaler sur un `motion.*` (`<motion.div {...presets.entree} />`). */
export interface PresetAnimation {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
}

/** Cascade : variantes du conteneur et des éléments (`variants` + `initial="masque"` + `animate="visible"`). */
export interface PresetCascade {
  conteneur: Variants;
  element: Variants;
}

export interface PresetsMouvement {
  /** Apparition : fondu + léger glissé vers le haut. */
  entree: PresetAnimation;
  /** Disparition : fondu + léger glissé vers le bas. */
  sortie: PresetAnimation;
  /** Transition de page : fondu + léger glissé horizontal-vertical. */
  page: PresetAnimation;
  /** Apparition échelonnée d'une liste d'éléments. */
  cascade: PresetCascade;
  ressort: Transition;
  ressortDoux: Transition;
  /** Vrai quand les préréglages ont été neutralisés (mouvement réduit). */
  reduit: boolean;
}

const T_ENTREE: Transition = { duration: 0.32, ease: COURBE_SORTIE };
const T_SORTIE: Transition = { duration: 0.18, ease: 'easeIn' };
const T_PAGE: Transition = { duration: 0.28, ease: COURBE_SORTIE };
const PAS_CASCADE = 0.04;

/** Préréglages normaux. */
export const PRESETS_MOUVEMENT: PresetsMouvement = {
  entree: {
    initial: { opacity: 0, y: DEPLACEMENT },
    animate: { opacity: 1, y: 0, transition: T_ENTREE },
    exit: { opacity: 0, y: DEPLACEMENT / 2, transition: T_SORTIE },
  },
  sortie: {
    initial: { opacity: 1, y: 0 },
    animate: { opacity: 1, y: 0, transition: T_ENTREE },
    exit: { opacity: 0, y: DEPLACEMENT, transition: T_SORTIE },
  },
  page: {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0, transition: T_PAGE },
    exit: { opacity: 0, y: -4, transition: T_SORTIE },
  },
  cascade: {
    conteneur: {
      masque: {},
      visible: { transition: { staggerChildren: PAS_CASCADE, delayChildren: 0.04 } },
    },
    element: {
      masque: { opacity: 0, y: DEPLACEMENT },
      visible: { opacity: 1, y: 0, transition: T_ENTREE },
    },
  },
  ressort,
  ressortDoux,
  reduit: false,
};

const INSTANTANE: Transition = { duration: 0 };

/** Préréglages neutralisés : ni déplacement, ni durée, ni échelonnement ; l'état final est atteint immédiatement. */
export const PRESETS_REDUITS: PresetsMouvement = {
  entree: {
    initial: { opacity: 1 },
    animate: { opacity: 1, transition: INSTANTANE },
    exit: { opacity: 1, transition: INSTANTANE },
  },
  sortie: {
    initial: { opacity: 1 },
    animate: { opacity: 1, transition: INSTANTANE },
    exit: { opacity: 1, transition: INSTANTANE },
  },
  page: {
    initial: { opacity: 1 },
    animate: { opacity: 1, transition: INSTANTANE },
    exit: { opacity: 1, transition: INSTANTANE },
  },
  cascade: {
    conteneur: { masque: {}, visible: { transition: { staggerChildren: 0, delayChildren: 0 } } },
    element: { masque: { opacity: 1 }, visible: { opacity: 1, transition: INSTANTANE } },
  },
  ressort: INSTANTANE,
  ressortDoux: INSTANTANE,
  reduit: true,
};

/** Renvoie les préréglages adaptés à la préférence de mouvement (réduit : neutralisés). */
export function useTransitionsMouvement(): PresetsMouvement {
  return useMotionReduite() ? PRESETS_REDUITS : PRESETS_MOUVEMENT;
}
