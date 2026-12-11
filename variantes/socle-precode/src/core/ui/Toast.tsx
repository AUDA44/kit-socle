import { AnimatePresence, motion } from 'framer-motion';
import { useMotionReduite as useReducedMotion } from './useMotionReduite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';

export type TonToast = 'succes' | 'info' | 'erreur';

export interface OptionsToast {
  message: ReactNode;
  ton?: TonToast;
  /** Affiche un bouton « Annuler » qui appelle cette fonction puis ferme le toast. */
  annuler?: () => void;
  /** Action facultative (ex. « Annuler ») : bouton qui appelle `onClick` puis ferme le toast. */
  action?: { libelle: string; onClick: () => void };
  /** Durée d'affichage en ms (défaut 6 000, 0 = jusqu'à fermeture). */
  duree?: number;
}

interface Toast extends OptionsToast {
  id: number;
}

interface ContexteToast {
  afficher: (options: OptionsToast) => number;
  fermer: (id: number) => void;
}

const Contexte = createContext<ContexteToast | null>(null);

const TONS: Record<TonToast, { icone: NomIcone; classe: string }> = {
  succes: { icone: 'coche', classe: 'text-success' },
  info: { icone: 'info', classe: 'text-info' },
  erreur: { icone: 'alerte', classe: 'text-danger' },
};

function ElementToast({ toast, onFermer }: { toast: Toast; onFermer: () => void }) {
  const reduit = useReducedMotion();
  const { duree = 6000, ton = 'succes' } = toast;
  useEffect(() => {
    if (duree <= 0) return;
    const t = window.setTimeout(onFermer, duree);
    return () => window.clearTimeout(t);
  }, [duree, onFermer]);

  return (
    <motion.div
      layout={!reduit}
      initial={reduit ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduit ? 0 : 12 }}
      transition={{ duration: reduit ? 0 : 0.2 }}
      role={ton === 'erreur' ? 'alert' : 'status'}
      className="surface surface-flottante pointer-events-auto flex min-h-12 items-center gap-3 py-2 pl-4 pr-2 text-[14px] text-ink shadow-pop"
      data-testid="toast"
    >
      <Icon nom={TONS[ton].icone} taille={18} epaisseur={2} className={TONS[ton].classe} />
      <span className="min-w-0 flex-1">{toast.message}</span>
      {toast.annuler && (
        <button
          type="button"
          onClick={() => {
            toast.annuler?.();
            onFermer();
          }}
          className="min-h-9 rounded-lg px-3 font-medium text-link hover:bg-surface-hover"
        >
          Annuler
        </button>
      )}
      {toast.action && (
        <button
          type="button"
          data-testid="toast-action"
          onClick={() => {
            toast.action?.onClick();
            onFermer();
          }}
          className="min-h-9 rounded-lg px-3 font-medium text-link hover:bg-surface-hover"
        >
          {toast.action.libelle}
        </button>
      )}
      <button
        type="button"
        onClick={onFermer}
        aria-label="Fermer la notification"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-hover"
      >
        <Icon nom="fermer" taille={16} epaisseur={2} />
      </button>
    </motion.div>
  );
}

/** Fournit `useToast()` et affiche la pile de toasts en bas à droite. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const prochainId = useRef(1);

  const fermer = useCallback((id: number) => setToasts((l) => l.filter((t) => t.id !== id)), []);
  const afficher = useCallback((options: OptionsToast) => {
    const id = prochainId.current++;
    setToasts((l) => [...l.slice(-3), { ...options, id }]);
    return id;
  }, []);

  const valeur = useMemo(() => ({ afficher, fermer }), [afficher, fermer]);
  return (
    <Contexte.Provider value={valeur}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          className={cx('pointer-events-none fixed bottom-6 right-6 z-[60] flex w-[min(420px,calc(100vw-48px))] flex-col gap-2')}
        >
          <AnimatePresence initial={false}>
            {toasts.map((t) => (
              <ElementToastStable key={t.id} toast={t} fermer={fermer} />
            ))}
          </AnimatePresence>
        </div>,
        document.body,
      )}
    </Contexte.Provider>
  );
}

function ElementToastStable({ toast, fermer }: { toast: Toast; fermer: (id: number) => void }) {
  const onFermer = useCallback(() => fermer(toast.id), [fermer, toast.id]);
  return <ElementToast toast={toast} onFermer={onFermer} />;
}

export function useToast(): ContexteToast {
  const c = useContext(Contexte);
  if (!c) throw new Error('useToast doit être utilisé dans ToastProvider');
  return c;
}
