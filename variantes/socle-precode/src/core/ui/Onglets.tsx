import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cx } from './cx';
import { useMotionReduite } from './useMotionReduite';

export interface Onglet<V extends string> {
  id: V;
  libelle: string;
  /** Nombre affiché à côté du libellé (éléments de l'onglet). */
  compteur?: number;
  contenu: ReactNode;
}

export interface OngletsProps<V extends string> {
  onglets: ReadonlyArray<Onglet<V>>;
  actif: V;
  onChange: (id: V) => void;
  /** Libellé accessible de la liste d'onglets. */
  libelle: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * Onglets d'une fiche (`role="tablist"`) : flèches gauche / droite, Début / Fin ; indicateur qui glisse d'un onglet
 * à l'autre (coupé en mouvement réduit) ; seul le panneau actif est rendu.
 */
export function Onglets<V extends string>({ onglets, actif, onChange, libelle, className, ...reste }: OngletsProps<V>) {
  const id = useId();
  const reduit = useMotionReduite();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const courant = onglets.find((o) => o.id === actif) ?? onglets[0];

  const surTouche = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let cible: number | null = null;
    if (e.key === 'ArrowRight') cible = (index + 1) % onglets.length;
    else if (e.key === 'ArrowLeft') cible = (index - 1 + onglets.length) % onglets.length;
    else if (e.key === 'Home') cible = 0;
    else if (e.key === 'End') cible = onglets.length - 1;
    if (cible === null) return;
    e.preventDefault();
    const o = onglets[cible];
    if (!o) return;
    onChange(o.id);
    refs.current[cible]?.focus();
  };

  return (
    <div className={cx('flex flex-col gap-4', className)} data-testid={reste['data-testid']}>
      <div role="tablist" aria-label={libelle} className="flex gap-1 border-b border-line">
        {onglets.map((o, i) => {
          const selectionne = o.id === courant?.id;
          return (
            <button
              key={o.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-onglet-${o.id}`}
              aria-selected={selectionne}
              aria-controls={`${id}-panneau-${o.id}`}
              tabIndex={selectionne ? 0 : -1}
              onClick={() => onChange(o.id)}
              onKeyDown={(e) => surTouche(e, i)}
              data-testid={`onglet-${o.id}`}
              className={cx(
                'relative -mb-px inline-flex min-h-10 items-center gap-1.5 border-b-2 px-3 text-[14px] transition-colors duration-150',
                'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                selectionne ? 'font-medium text-ink' : 'border-transparent text-muted hover:text-ink',
                selectionne && reduit ? 'border-accent' : 'border-transparent',
              )}
            >
              {o.libelle}
              {o.compteur !== undefined && (
                <span className="rounded-md bg-neutral-bg px-1.5 font-mono text-[11px] leading-5 text-neutral">{o.compteur}</span>
              )}
              {selectionne && !reduit && (
                <motion.span
                  aria-hidden="true"
                  layoutId={`${id}-indicateur`}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>
      {courant && (
        <div
          role="tabpanel"
          id={`${id}-panneau-${courant.id}`}
          aria-labelledby={`${id}-onglet-${courant.id}`}
          tabIndex={0}
          className="rounded-ctl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          data-testid={`panneau-${courant.id}`}
        >
          {courant.contenu}
        </div>
      )}
    </div>
  );
}
