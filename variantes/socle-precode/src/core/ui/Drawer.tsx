import { AnimatePresence, motion } from 'framer-motion';
import { useMotionReduite as useReducedMotion } from './useMotionReduite';
import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useModal } from './useModal';

export interface DrawerProps {
  ouvert: boolean;
  onFermer: () => void;
  titre: ReactNode;
  /** Ligne au-dessus du titre (référence, contexte). */
  surtitre?: ReactNode;
  /** Actions dans l'en-tête (avant le bouton Fermer). */
  actions?: ReactNode;
  pied?: ReactNode;
  largeur?: number;
  /**
   * Focus à l'ouverture : `premier` (défaut) = premier champ ou bouton, pour un panneau de saisie ; `panneau` = le
   * panneau lui-même, pour une fiche en lecture. Un élément marqué `data-autofocus` l'emporte dans les deux cas.
   */
  focusInitial?: 'premier' | 'panneau';
  children: ReactNode;
  'data-testid'?: string;
}

/** Panneau latéral (520 px) glissant depuis la droite. */
export function Drawer({
  ouvert,
  onFermer,
  titre,
  surtitre,
  actions,
  pied,
  largeur = 520,
  focusInitial = 'premier',
  children,
  ...reste
}: DrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const idTitre = useId();
  const reduit = useReducedMotion();
  useModal(ref, ouvert, onFermer, focusInitial);

  return createPortal(
    <AnimatePresence>
      {ouvert && (
        <div className="fixed inset-0 z-40">
          <motion.div
            className="absolute inset-0 bg-overlay"
            onClick={onFermer}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduit ? 0 : 0.2 }}
            aria-hidden="true"
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={idTitre}
            tabIndex={-1}
            className="surface surface-flottante absolute bottom-0 right-0 top-0 flex max-w-full flex-col text-ink shadow-pop outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            style={{ width: largeur, borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
            initial={reduit ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={reduit ? { opacity: 0 } : { x: '100%' }}
            transition={{ duration: reduit ? 0 : 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            data-testid={reste['data-testid']}
          >
            <header className="flex items-start gap-3 border-b border-line px-6 py-5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {surtitre && <span className="text-[13px] text-muted">{surtitre}</span>}
                <h2 id={idTitre} className="m-0 text-[18px] font-semibold leading-snug">
                  {titre}
                </h2>
              </div>
              {actions}
              <button
                type="button"
                onClick={onFermer}
                aria-label="Fermer le panneau"
                className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-ctl text-muted hover:bg-surface-hover hover:text-ink"
              >
                <Icon nom="fermer" taille={18} epaisseur={2} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {pied && <footer className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">{pied}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
