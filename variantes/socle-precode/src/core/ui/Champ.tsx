import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';

export interface ChampProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  libelle: ReactNode;
  /** Aide affichée sous le champ. */
  aide?: ReactNode;
  /** Message d'erreur : bordure rouge, `aria-invalid`, annoncé avec le champ. */
  erreur?: string | undefined;
}

/** Champ de saisie libellé (style maquette Connexion : 44 px, rayon 10 px, contour de focus indigo). */
export const Champ = forwardRef<HTMLInputElement, ChampProps>(function Champ({ libelle, aide, erreur, className, ...reste }, ref) {
  const id = useId();
  const idAide = aide ? `${id}-aide` : undefined;
  const idErreur = erreur ? `${id}-erreur` : undefined;
  const decrit = [idErreur, idAide].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium">
        {libelle}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decrit}
        className={cx(
          'min-h-11 rounded-[10px] border bg-surface px-3.5 text-[14px] text-ink placeholder:text-muted',
          'focus:border-focus focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-focus',
          erreur ? 'border-danger' : 'border-line-input',
        )}
        {...reste}
      />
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
});
