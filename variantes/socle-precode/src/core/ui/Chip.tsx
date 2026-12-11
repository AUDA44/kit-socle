import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';

const BASE = 'inline-flex items-center gap-1.5 min-h-9 rounded-full border text-[13px] transition-colors duration-150 whitespace-nowrap';

function classesChip(actif: boolean): string {
  return cx(
    BASE,
    actif
      ? 'bg-accent-soft border-accent-soft-line text-accent-soft-ink font-medium'
      : 'bg-surface border-line-strong text-ink-3 hover:bg-surface-hover',
  );
}

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Filtre actif (aria-pressed). */
  actif?: boolean;
  icone?: NomIcone;
  /** Si fourni, la puce affiche un bouton « Retirer ». */
  onRetirer?: () => void;
  children: ReactNode;
}

/** Puce de filtre on/off, éventuellement retirable. */
export function Chip({ actif = false, icone, onRetirer, className, children, type = 'button', ...reste }: ChipProps) {
  const contenu = (
    <>
      {icone && <Icon nom={icone} taille={16} epaisseur={2} />}
      {children}
    </>
  );
  if (onRetirer) {
    const libelle = typeof children === 'string' ? children : 'filtre';
    return (
      <span className={cx(classesChip(actif), 'pl-3.5 pr-1', className)}>
        <button type={type} className="inline-flex items-center gap-1.5 min-h-9 bg-transparent" aria-pressed={actif} {...reste}>
          {contenu}
        </button>
        <button
          type="button"
          onClick={onRetirer}
          aria-label={`Retirer ${libelle}`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-surface-hover"
        >
          <Icon nom="fermer" taille={14} epaisseur={2} />
        </button>
      </span>
    );
  }
  return (
    <button type={type} aria-pressed={actif} className={cx(classesChip(actif), 'px-3.5', className)} {...reste}>
      {contenu}
    </button>
  );
}
