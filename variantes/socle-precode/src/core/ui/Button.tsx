import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';
import { useMotionReduite } from './useMotionReduite';

export type VarianteBouton = 'primaire' | 'secondaire' | 'fantome' | 'danger';
export type TailleBouton = 'md' | 'sm';

const VARIANTES: Record<VarianteBouton, string> = {
  primaire: 'bg-accent border-accent text-accent-ink hover:bg-accent-hover hover:border-accent-hover',
  secondaire: 'bg-surface border-line-strong text-ink-2 hover:bg-surface-hover',
  fantome: 'bg-transparent border-transparent text-ink-2 hover:bg-surface-hover',
  danger: 'bg-danger-solid border-danger-solid text-accent-ink hover:bg-danger-solid-hover',
};

/** Classes d'un bouton, réutilisables sur un lien `<a>` qui doit ressembler à un bouton. */
export function classesBouton(variante: VarianteBouton = 'secondaire', taille: TailleBouton = 'md', iconeSeule = false): string {
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-ctl border font-medium no-underline',
    'transition duration-150 disabled:cursor-not-allowed disabled:opacity-50',
    'active:scale-[0.98] disabled:active:scale-100 motion-reduce:active:scale-100',
    taille === 'md' ? 'min-h-10 text-[14px]' : 'min-h-[34px] text-[13px]',
    iconeSeule ? (taille === 'md' ? 'w-10 px-0' : 'w-[34px] px-0') : taille === 'md' ? 'px-4' : 'px-3',
    VARIANTES[variante],
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBouton;
  taille?: TailleBouton;
  icone?: NomIcone;
  /** Bouton icône seule : `aria-label` obligatoire. */
  iconeSeule?: boolean;
  /** Action en cours : spinner, `aria-busy`, bouton désactivé. */
  chargement?: boolean;
  /** Affiche brièvement une coche animée quand il passe à `true` (ignoré en mouvement réduit). */
  succes?: boolean;
  children?: ReactNode;
}

/** Durée d'affichage de la coche de succès (ms). */
const DUREE_SUCCES = 1600;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variante = 'secondaire',
    taille = 'md',
    icone,
    iconeSeule = false,
    chargement = false,
    succes = false,
    disabled,
    className,
    type = 'button',
    children,
    ...reste
  },
  ref,
) {
  const reduit = useMotionReduite();
  const [coche, setCoche] = useState(false);
  useEffect(() => {
    if (!succes || reduit) {
      setCoche(false);
      return;
    }
    setCoche(true);
    const t = window.setTimeout(() => setCoche(false), DUREE_SUCCES);
    return () => window.clearTimeout(t);
  }, [succes, reduit]);

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || chargement}
      aria-busy={chargement || undefined}
      className={cx(classesBouton(variante, taille, iconeSeule), className)}
      {...reste}
    >
      {chargement ? (
        <svg
          viewBox="0 0 24 24"
          width={16}
          height={16}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
          data-testid="bouton-spinner"
          className={reduit ? undefined : 'animate-spin'}
        >
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      ) : coche ? (
        <Icon nom="coche" taille={16} epaisseur={2.5} className="animate-fondu" data-testid="bouton-coche" />
      ) : (
        icone && <Icon nom={icone} taille={16} epaisseur={2} />
      )}
      {children}
    </button>
  );
});
