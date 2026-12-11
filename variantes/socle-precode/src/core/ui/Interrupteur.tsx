import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export interface InterrupteurProps {
  libelle: ReactNode;
  actif: boolean;
  onChange: (actif: boolean) => void;
  aide?: ReactNode;
  disabled?: boolean;
  className?: string;
  'data-testid'?: string;
}

/** Interrupteur (`role="switch"`) : le libellé fait partie du bouton, donc cliquable. */
export function Interrupteur({ libelle, actif, onChange, aide, disabled, className, ...reste }: InterrupteurProps) {
  const idAide = useId();
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={actif}
        aria-describedby={aide ? idAide : undefined}
        disabled={disabled}
        onClick={() => onChange(!actif)}
        data-testid={reste['data-testid']}
        className={cx(
          'inline-flex min-h-8 items-center gap-3 rounded-ctl text-left text-[14px] text-ink',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            'relative inline-block h-6 w-10 flex-none rounded-full border transition-colors duration-150 motion-reduce:transition-none',
            actif ? 'border-accent bg-accent' : 'border-line-strong bg-surface-2',
          )}
        >
          <span
            className={cx(
              'absolute left-0.5 top-0.5 h-4 w-4 rounded-full shadow-sm transition-transform duration-150 motion-reduce:transition-none',
              // Pastille opaque (le fond « surface » est translucide dans les thèmes en verre).
              actif ? 'translate-x-4 bg-accent-ink' : 'bg-ink-3',
            )}
          />
        </span>
        <span>{libelle}</span>
      </button>
      {aide && (
        <span id={idAide} className="text-[12px] text-muted">
          {aide}
        </span>
      )}
    </div>
  );
}
