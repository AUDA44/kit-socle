import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

export interface OptionSelection<V extends string> {
  valeur: V;
  libelle: string;
  desactive?: boolean;
}

export interface SelectionProps<V extends string> extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'value' | 'onChange'> {
  libelle: ReactNode;
  options: ReadonlyArray<OptionSelection<V>>;
  /** Valeur choisie ; `''` = aucune. */
  valeur: V | '';
  onChange: (valeur: V | '') => void;
  /** Libellé de l'option vide (valeur `''`) ; sans lui, aucune option vide n'est proposée. */
  optionVide?: string;
  aide?: ReactNode;
  erreur?: string | undefined;
}

/** Liste déroulante native stylée, avec libellé, aide et erreur reliées au champ. */
function SelectionInterne<V extends string>(
  { libelle, options, valeur, onChange, optionVide, aide, erreur, className, ...reste }: SelectionProps<V>,
  ref: React.ForwardedRef<HTMLSelectElement>,
) {
  const id = useId();
  const idAide = aide ? `${id}-aide` : undefined;
  const idErreur = erreur ? `${id}-erreur` : undefined;
  const decrit = [idErreur, idAide].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium">
        {libelle}
      </label>
      <div className="relative">
        <select
          ref={ref}
          id={id}
          value={valeur}
          onChange={(e) => onChange(e.target.value as V | '')}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={decrit}
          className={cx(
            'min-h-11 w-full appearance-none rounded-[10px] border bg-surface pl-3.5 pr-10 text-[14px] text-ink',
            'focus:border-focus focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-focus',
            'disabled:cursor-not-allowed disabled:opacity-50',
            erreur ? 'border-danger' : 'border-line-input',
          )}
          {...reste}
        >
          {optionVide !== undefined && <option value="">{optionVide}</option>}
          {options.map((o) => (
            <option key={o.valeur} value={o.valeur} disabled={o.desactive}>
              {o.libelle}
            </option>
          ))}
        </select>
        <Icon nom="chevron-bas" taille={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
      </div>
      {erreur && (
        <span id={idErreur} className="text-[12px] text-danger">
          {erreur}
        </span>
      )}
      {aide && (
        <span id={idAide} className="text-[12px] text-muted">
          {aide}
        </span>
      )}
    </div>
  );
}

export const Selection = forwardRef(SelectionInterne) as <V extends string>(
  props: SelectionProps<V> & { ref?: React.Ref<HTMLSelectElement> },
) => ReturnType<typeof SelectionInterne>;
