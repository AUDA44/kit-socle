import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export interface CurseurProps {
  libelle: ReactNode;
  valeur: number;
  onChange: (valeur: number) => void;
  min?: number;
  max?: number;
  pas?: number;
  /** Unité ajoutée à la valeur affichée (ex. « % », « j »). */
  unite?: string;
  aide?: ReactNode;
  disabled?: boolean;
  className?: string;
  'data-testid'?: string;
}

/** Curseur (`input range`) avec libellé et valeur affichée. */
export function Curseur({
  libelle,
  valeur,
  onChange,
  min = 0,
  max = 100,
  pas = 1,
  unite,
  aide,
  disabled,
  className,
  ...reste
}: CurseurProps) {
  const id = useId();
  const idAide = aide ? `${id}-aide` : undefined;
  const texte = `${valeur}${unite ? ` ${unite}` : ''}`;
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium">
          {libelle}
        </label>
        <output htmlFor={id} data-testid="curseur-valeur" className="text-[13px] tabular-nums text-ink-2">
          {texte}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={pas}
        value={valeur}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={texte}
        aria-describedby={idAide}
        data-testid={reste['data-testid']}
        className={cx(
          'h-6 w-full cursor-pointer accent-accent',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      />
      {aide && (
        <span id={idAide} className="text-[12px] text-muted">
          {aide}
        </span>
      )}
    </div>
  );
}
