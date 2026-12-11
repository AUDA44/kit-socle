import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button, type TailleBouton, type VarianteBouton } from './Button';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';

export interface ActionMenu {
  id: string;
  libelle: string;
  icone?: NomIcone;
  onSelect: () => void;
  /** Action destructive : affichée en rouge. */
  danger?: boolean;
  desactive?: boolean;
  testId?: string;
}

export interface MenuActionsProps {
  actions: ReadonlyArray<ActionMenu>;
  /** Texte du bouton (défaut « Actions »). */
  libelle?: string;
  variante?: VarianteBouton;
  taille?: TailleBouton;
  /** Côté d'ancrage du menu sous le bouton. */
  alignement?: 'debut' | 'fin';
  /** Bouton réduit à cette icône (le libellé devient son nom accessible et son info-bulle). */
  icone?: NomIcone;
  className?: string;
  'data-testid'?: string;
}

/** Bouton « Actions » ouvrant un menu (`role="menu"`) : flèches, Début/Fin, Échap, focus rendu au bouton. */
export function MenuActions({
  actions,
  libelle = 'Actions',
  variante = 'secondaire',
  taille = 'md',
  alignement = 'fin',
  icone,
  className,
  ...reste
}: MenuActionsProps) {
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const focusInitial = useRef<'premier' | 'dernier'>('premier');

  const actifs = () => items.current.filter((el): el is HTMLButtonElement => !!el && !el.disabled);

  const fermer = (rendreFocus: boolean) => {
    setOuvert(false);
    if (rendreFocus) bouton.current?.focus();
  };

  // À l'ouverture, place le focus sur le premier (ou dernier) élément actif.
  useEffect(() => {
    if (!ouvert) return;
    const liste = actifs();
    (focusInitial.current === 'dernier' ? liste[liste.length - 1] : liste[0])?.focus();
  }, [ouvert]);

  // Clic en dehors : ferme sans voler le focus.
  useEffect(() => {
    if (!ouvert) return;
    const surClic = (e: MouseEvent) => {
      if (racine.current && !racine.current.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', surClic);
    return () => document.removeEventListener('mousedown', surClic);
  }, [ouvert]);

  const surToucheBouton = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      focusInitial.current = e.key === 'ArrowUp' ? 'dernier' : 'premier';
      setOuvert(true);
    }
  };

  const surToucheMenu = (e: KeyboardEvent<HTMLDivElement>) => {
    const liste = actifs();
    const i = liste.indexOf(document.activeElement as HTMLButtonElement);
    let cible: HTMLButtonElement | undefined;
    switch (e.key) {
      case 'ArrowDown':
        cible = liste[(i + 1) % liste.length];
        break;
      case 'ArrowUp':
        cible = liste[(i - 1 + liste.length) % liste.length];
        break;
      case 'Home':
        cible = liste[0];
        break;
      case 'End':
        cible = liste[liste.length - 1];
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        fermer(true);
        return;
      case 'Tab':
        setOuvert(false);
        return;
      default:
        return;
    }
    e.preventDefault();
    cible?.focus();
  };

  return (
    <div ref={racine} className={cx('relative inline-block', className)}>
      <Button
        ref={bouton}
        variante={variante}
        taille={taille}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={ouvert ? `${id}-menu` : undefined}
        data-testid={reste['data-testid'] ?? 'menu-actions-bouton'}
        onClick={() => {
          focusInitial.current = 'premier';
          setOuvert((o) => !o);
        }}
        onKeyDown={surToucheBouton}
        aria-label={icone ? libelle : undefined}
        title={icone ? libelle : undefined}
        className={icone ? 'h-7 w-7 !px-0' : undefined}
      >
        {icone ? (
          <Icon nom={icone} taille={16} epaisseur={2} />
        ) : (
          <>
            {libelle}
            <Icon nom="chevron-bas" taille={14} epaisseur={2} />
          </>
        )}
      </Button>
      {ouvert && (
        <div
          id={`${id}-menu`}
          role="menu"
          tabIndex={-1}
          aria-label={libelle}
          onKeyDown={surToucheMenu}
          data-testid="menu-actions"
          className={cx(
            'absolute z-40 mt-1 min-w-48 rounded-xl border border-line bg-surface p-1 shadow-pop',
            alignement === 'fin' ? 'right-0' : 'left-0',
          )}
        >
          {actions.map((a, i) => (
            <button
              key={a.id}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={a.desactive}
              data-testid={a.testId}
              onClick={() => {
                fermer(true);
                a.onSelect();
              }}
              className={cx(
                'flex min-h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[14px]',
                'focus:outline-none focus-visible:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                'hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50',
                a.danger ? 'text-danger' : 'text-ink',
              )}
            >
              {a.icone && <Icon nom={a.icone} taille={16} epaisseur={2} />}
              {a.libelle}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
