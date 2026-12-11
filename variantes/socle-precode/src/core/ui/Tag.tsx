import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export type TonTag =
  | 'anomalie'
  | 'demande'
  | 'bloquant'
  | 'majeur'
  | 'mineur'
  | 'campagne'
  | 'reportee'
  | 'succes'
  | 'danger'
  | 'avertissement'
  | 'info'
  | 'neutre'
  | 'accent';

const TONS: Record<TonTag, string> = {
  anomalie: 'bg-nat-anomalie-bg text-nat-anomalie',
  demande: 'bg-nat-demande-bg text-nat-demande',
  bloquant: 'bg-sev-bloquant-bg text-sev-bloquant',
  majeur: 'bg-sev-majeur-bg text-sev-majeur',
  mineur: 'bg-sev-mineur-bg text-sev-mineur',
  campagne: 'bg-rec-campagne-bg text-rec-campagne',
  reportee: 'bg-rec-reportee-bg text-rec-reportee',
  succes: 'bg-success-bg text-success',
  danger: 'bg-danger-bg text-danger',
  avertissement: 'bg-warning-bg text-warning',
  info: 'bg-info-bg text-info',
  neutre: 'bg-neutral-bg text-neutral',
  accent: 'bg-accent-soft text-accent-soft-ink',
};

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  ton?: TonTag;
  /** Classe de couleur d'une pastille (ex. `bg-ph-encours`) affichée avant le libellé. */
  point?: string;
  mono?: boolean;
  children: ReactNode;
}

/** Étiquette colorée ; la couleur est toujours doublée d'un libellé. */
export function Tag({ ton = 'neutre', point, mono = false, className, children, ...reste }: TagProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-[5px] whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium',
        mono && 'font-mono',
        TONS[ton],
        className,
      )}
      {...reste}
    >
      {point && <span aria-hidden="true" className={cx('h-2 w-2 flex-none rounded-full', point)} />}
      {children}
    </span>
  );
}
