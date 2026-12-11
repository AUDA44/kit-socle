import { useId, useRef, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { useMotionReduite } from './useMotionReduite';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';

export interface OptionSegmented<V extends string> {
  valeur: V;
  libelle: string;
  icone?: NomIcone;
  testId?: string;
}

export interface SegmentedProps<V extends string> {
  options: ReadonlyArray<OptionSegmented<V>>;
  valeur: V;
  onChange: (v: V) => void;
  /** Libellé accessible du groupe. */
  libelle: string;
  className?: string;
  glissant?: boolean;
  cleGlissement?: string;
}

/** Sélecteur segmenté (groupe radio : flèches pour changer d'option). */
export function Segmented<V extends string>({
  options,
  valeur,
  onChange,
  libelle,
  className,
  glissant = false,
  cleGlissement,
}: SegmentedProps<V>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const id = useId();
  const reduit = useMotionReduite();

  const surTouche = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let cible: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') cible = (index + 1) % options.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') cible = (index - 1 + options.length) % options.length;
    else if (e.key === 'Home') cible = 0;
    else if (e.key === 'End') cible = options.length - 1;
    if (cible === null) return;
    e.preventDefault();
    const opt = options[cible];
    if (!opt) return;
    onChange(opt.valeur);
    refs.current[cible]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={libelle}
      className={cx(
        'inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-ctl border border-line-strong bg-surface-2 p-[3px]',
        className,
      )}
    >
      {options.map((o, i) => {
        const actif = o.valeur === valeur;
        // Aucune option choisie : la première reste atteignable à la tabulation.
        const atteignable = actif || (i === 0 && !options.some((x) => x.valeur === valeur));
        return (
          <button
            key={o.valeur}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            data-testid={o.testId}
            aria-checked={actif}
            tabIndex={atteignable ? 0 : -1}
            onClick={() => onChange(o.valeur)}
            onKeyDown={(e) => surTouche(e, i)}
            className={cx(
              'relative isolate inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors duration-150',
              actif
                ? `${glissant && !reduit ? '' : 'bg-[var(--surface-opaque,var(--surface))] shadow-sm'} text-ink font-medium`
                : 'text-muted hover:text-ink',
            )}
          >
            {actif && glissant && !reduit && (
              <motion.span
                aria-hidden="true"
                layoutId={`segment-${cleGlissement ?? id}`}
                initial={false}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-[var(--surface-opaque,var(--surface))] shadow-sm"
                data-testid="pastille-segment"
              />
            )}
            {o.icone && <Icon nom={o.icone} taille={16} />}
            {o.libelle}
          </button>
        );
      })}
    </div>
  );
}
