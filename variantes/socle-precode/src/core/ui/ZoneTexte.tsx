import { forwardRef, useId, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';

export interface ZoneTexteProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  libelle: ReactNode;
  /** Aide affichée sous le champ. */
  aide?: ReactNode;
  /** Message d'erreur : bordure rouge, `aria-invalid`, annoncé avec le champ. */
  erreur?: string | undefined;
}

/** Zone de texte libellée sur plusieurs lignes (commentaires), même apparence et mêmes états que `Champ`. */
export const ZoneTexte = forwardRef<HTMLTextAreaElement, ZoneTexteProps>(function ZoneTexte(
  { libelle, aide, erreur, className, rows = 4, ...reste },
  ref,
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
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decrit}
        className={cx(
          'min-h-11 resize-y rounded-[10px] border bg-surface px-3.5 py-2.5 text-[14px] leading-relaxed text-ink placeholder:text-muted',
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
