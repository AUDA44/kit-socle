import { AnimatePresence, motion } from 'framer-motion';
import { useMotionReduite as useReducedMotion } from './useMotionReduite';
import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useModal } from './useModal';

export interface DialogProps {
  ouvert: boolean;
  onFermer: () => void;
  titre: ReactNode;
  description?: ReactNode;
  /** Boutons du pied (Annuler / Confirmer). */
  actions?: ReactNode;
  largeur?: number;
  /** Rôle `alertdialog` pour une confirmation destructive. */
  alerte?: boolean;
  children?: ReactNode;
  'data-testid'?: string;
}

/** Boîte de dialogue modale centrée. */
export function Dialog({ ouvert, onFermer, titre, description, actions, largeur = 480, alerte = false, children, ...reste }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const idTitre = useId();
  const idDescription = useId();
  const reduit = useReducedMotion();
  useModal(ref, ouvert, onFermer);

  return createPortal(
    <AnimatePresence>
      {ouvert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <motion.div
            className="absolute inset-0 bg-overlay"
            onClick={onFermer}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduit ? 0 : 0.15 }}
            aria-hidden="true"
          />
          <motion.div
            ref={ref}
            role={alerte ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby={idTitre}
            aria-describedby={description ? idDescription : undefined}
            tabIndex={-1}
            className="surface surface-flottante relative flex max-h-full w-full flex-col gap-4 p-6 text-ink shadow-pop outline-none"
            style={{ maxWidth: largeur }}
            initial={reduit ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduit ? 0 : 8 }}
            transition={{ duration: reduit ? 0 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            data-surface="dialogue"
            data-testid={reste['data-testid']}
          >
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 id={idTitre} className="m-0 text-[18px] font-semibold">
                  {titre}
                </h2>
                {description && (
                  <p id={idDescription} className="m-0 text-[13px] text-muted">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onFermer}
                aria-label="Fermer"
                className="-mr-2 -mt-2 inline-flex h-10 w-10 flex-none items-center justify-center rounded-ctl text-muted hover:bg-surface-hover hover:text-ink"
              >
                <Icon nom="fermer" taille={18} epaisseur={2} />
              </button>
            </div>
            {children && <div className="min-h-0 overflow-y-auto">{children}</div>}
            {actions && <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
