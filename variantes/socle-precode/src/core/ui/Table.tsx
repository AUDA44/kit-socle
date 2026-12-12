import { useEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { ariaSort, sensSuivant, trierLignes, type EtatTri, type ValeurTri } from './logiqueTableau';

export interface ColonneTable<T> {
  cle: string;
  entete: ReactNode;
  rendu: (ligne: T) => ReactNode;
  alignement?: 'gauche' | 'droite' | 'centre';
  largeur?: number | string;
  /** Police à chasse fixe (références, chiffres). */
  mono?: boolean;
  /** Colonne triable (bouton dans l'en-tête, `aria-sort`). */
  triable?: boolean;
  /** Valeur comparée au tri ; par défaut `ligne[cle]`. */
  valeurTri?: (ligne: T) => ValeurTri;
  /**
   * Colonne secondaire : masquée quand le tableau a moins de 1 040 px de large (poste de 1 280 px, menu ouvert), pour que les
   * colonnes principales tiennent sans défilement horizontal. L'information doit rester ailleurs (fiche, export, filtre).
   */
  secondaire?: boolean;
  /**
   * Colonne tertiaire : masquée quand le tableau a moins de 1 400 px de large (postes de 1 280 et 1 440 px, menu ouvert) ; pour
   * une liste dense dont toutes les colonnes ne tiennent qu'à partir de 1 920 px. Même exigence : l'information reste ailleurs.
   */
  tertiaire?: boolean;
  /**
   * Colonne souple (texte long tronqué : titre, client) : elle prend cette part (en % de la largeur du tableau) de la place libre
   * au lieu d'une largeur figée ; son contenu est un `TexteSouple` (plancher, plafond, points de suspension), qui ne compte que
   * pour son plancher dans la largeur minimale du tableau. Une liste dense tient ainsi malgré une police plus large ou une barre
   * de défilement verticale, et le texte s'élargit quand il y a de la place.
   */
  souple?: number;
}

export interface TableProps<T> {
  colonnes: ReadonlyArray<ColonneTable<T>>;
  lignes: readonly T[];
  cleLigne: (ligne: T) => string;
  /** Légende accessible (masquée visuellement). */
  legende: string;
  /** Contenu affiché quand il n'y a aucune ligne. */
  vide?: ReactNode;
  onLigne?: (ligne: T) => void;
  ligneActive?: string;
  /** Tri de départ (colonnes triables). */
  triInitial?: EtatTri | null;
  /** Pied de tableau (totaux) : contenu par clé de colonne, aligné comme la colonne. */
  pied?: Readonly<Record<string, ReactNode>>;
  /** `data-testid` d'une ligne. */
  testIdLigne?: (ligne: T) => string;
  /** Lignes denses sur une seule ligne (40 px) : le tableau défile horizontalement plutôt que de renvoyer à la ligne. */
  compacte?: boolean;
  /** Espacement horizontal des cellules réduit (8 px au lieu de 12) : listes denses qui doivent tenir menu ouvert. */
  serree?: boolean;
  /** Ordre affiché des lignes (clés), après tri : navigation précédent / suivant d'une fiche. */
  onOrdre?: (cles: readonly string[]) => void;
  /**
   * Nombre de lignes rendues d'abord (sobriété : taille du DOM) ; un bouton « Afficher N de plus » rend les suivantes.
   * Le tri, l'ordre signalé (`onOrdre`) et le pied portent toujours sur toutes les lignes ; la ligne active reste visible.
   */
  limite?: number;
  className?: string;
  'data-testid'?: string;
}

const ALIGN = { gauche: 'text-left', droite: 'text-right', centre: 'text-center' } as const;

/** Largeur d'en-tête : part de la place libre pour une colonne souple, sinon `largeur`. */
function styleEntete<T>(c: ColonneTable<T>) {
  if (c.souple !== undefined) return { width: `${c.souple}%` };
  return c.largeur !== undefined ? { width: c.largeur } : undefined;
}

export interface TexteSoupleProps extends HTMLAttributes<HTMLSpanElement> {
  /** Largeur en dessous de laquelle le texte ne se resserre plus (le tableau défile alors). */
  min: string;
  /** Largeur au-delà de laquelle le texte ne s'élargit plus. */
  max?: string;
}

/**
 * Texte d'une colonne souple (`ColonneTable.souple`) : occupe la largeur de la cellule entre `min` et `max`, tronqué par des
 * points de suspension ; ne compte que pour `min` dans la largeur minimale du tableau (largeur nulle, plancher par `max()`).
 * Un seul élément : sobriété des listes. Donner le texte complet en `title`.
 */
export function TexteSouple({ min, max, className, style, ...reste }: TexteSoupleProps) {
  return (
    <span
      className={cx('block truncate', className)}
      style={{ width: 0, minWidth: `max(${min}, 100%)`, maxWidth: max, ...style }}
      {...reste}
    />
  );
}

function valeurColonne<T>(c: ColonneTable<T>, ligne: T): ValeurTri {
  if (c.valeurTri) return c.valeurTri(ligne);
  const v = (ligne as Record<string, unknown>)[c.cle];
  return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v instanceof Date ? v : undefined;
}

/** Tableau de base (en-têtes collants, tri par colonne, pied de totaux, lignes cliquables au clavier si `onLigne`). */
export function Table<T>({
  colonnes,
  lignes,
  cleLigne,
  legende,
  vide,
  onLigne,
  ligneActive,
  triInitial = null,
  pied,
  testIdLigne,
  onOrdre,
  compacte = false,
  serree = false,
  limite,
  className,
  ...reste
}: TableProps<T>) {
  const [tri, setTri] = useState<EtatTri | null>(triInitial);
  const [affichees, setAffichees] = useState(limite ?? Number.POSITIVE_INFINITY);
  const [rangDeplie, setRangDeplie] = useState<number | null>(null);
  const triees = useMemo(() => {
    const colonne = tri ? colonnes.find((c) => c.cle === tri.cle && c.triable) : undefined;
    return colonne && tri ? trierLignes(lignes, (l) => valeurColonne(colonne, l), tri.sens) : lignes;
  }, [lignes, colonnes, tri]);
  const ordre = triees.map(cleLigne).join('\u0000');
  const indexActif = ligneActive === undefined ? -1 : triees.findIndex((l) => cleLigne(l) === ligneActive);
  const visibles = triees.slice(0, Math.max(affichees, indexActif + 1));
  const restantes = triees.length - visibles.length;
  const pas = limite ?? 0;
  const padX = serree ? 'px-2' : 'px-3';
  // « Afficher N de plus » : le focus clavier passe sur la première ligne dépliée (le bouton peut disparaître).
  const corps = useRef<HTMLTableSectionElement>(null);
  const aFocaliser = useRef<number | null>(null);
  useEffect(() => {
    const index = aFocaliser.current;
    if (index === null) return;
    aFocaliser.current = null;
    corps.current?.rows[index]?.focus();
  });
  useEffect(() => {
    onOrdre?.(ordre === '' ? [] : ordre.split('\u0000'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand l'ordre affiché change
  }, [ordre]);

  return (
    <div
      className={cx('overflow-auto', colonnes.some((c) => c.secondaire || c.tertiaire) && 'table-colonnes-secondaires', className)}
      data-testid={reste['data-testid']}
    >
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">{legende}</caption>
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th
                key={c.cle}
                scope="col"
                aria-sort={c.triable ? ariaSort(tri, c.cle) : undefined}
                className={cx(
                  'sticky top-0 z-[1] whitespace-nowrap border-b border-line bg-[var(--surface-opaque,var(--surface))] py-2.5 text-[12px] font-medium text-muted',
                  padX,
                  ALIGN[c.alignement ?? 'gauche'],
                  c.secondaire && 'col-secondaire',
                  c.tertiaire && 'col-tertiaire',
                )}
                style={styleEntete(c)}
              >
                {c.triable ? (
                  <button
                    type="button"
                    onClick={() => setTri(sensSuivant(tri, c.cle))}
                    className={cx(
                      'inline-flex min-h-7 items-center gap-1 rounded-sm bg-transparent p-0 font-medium text-inherit hover:text-ink',
                      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                      c.alignement === 'droite' && 'flex-row-reverse',
                    )}
                    data-testid={`trier-${c.cle}`}
                  >
                    {c.entete}
                    <Icon
                      nom={tri?.cle === c.cle ? (tri.sens === 'asc' ? 'chevron-haut' : 'chevron-bas') : 'deplier'}
                      taille={14}
                      className={tri?.cle === c.cle ? 'text-ink' : 'opacity-40'}
                    />
                  </button>
                ) : (
                  c.entete
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={corps}>
          {triees.length === 0 && vide !== undefined && (
            <tr>
              <td colSpan={colonnes.length} className="px-3 py-8 text-center text-muted">
                {vide}
              </td>
            </tr>
          )}
          {visibles.map((l, rang) => {
            const cle = cleLigne(l);
            const premiereDepliee = rangDeplie === rang;
            return (
              <tr
                key={cle}
                onClick={onLigne ? () => onLigne(l) : undefined}
                onKeyDown={
                  onLigne
                    ? (e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onLigne(l);
                        }
                      }
                    : undefined
                }
                tabIndex={onLigne ? 0 : premiereDepliee ? -1 : undefined}
                aria-current={ligneActive === cle ? 'true' : undefined}
                data-testid={testIdLigne?.(l)}
                className={cx(
                  'border-b border-line-soft',
                  onLigne &&
                    'cursor-pointer hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                  ligneActive === cle && 'bg-accent-soft',
                  !onLigne &&
                    premiereDepliee &&
                    'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                )}
              >
                {colonnes.map((c) => (
                  <td
                    key={c.cle}
                    className={cx(
                      padX,
                      'align-middle',
                      compacte ? 'h-10 whitespace-nowrap py-1.5' : 'py-2.5',
                      ALIGN[c.alignement ?? 'gauche'],
                      c.mono && 'font-mono',
                      c.secondaire && 'col-secondaire',
                      c.tertiaire && 'col-tertiaire',
                    )}
                  >
                    {c.rendu(l)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {restantes > 0 && (
          <tbody>
            <tr>
              <td colSpan={colonnes.length} className="border-b border-line-soft px-3 py-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    aFocaliser.current = visibles.length;
                    setRangDeplie(visibles.length);
                    setAffichees(visibles.length + pas);
                  }}
                  className={cx(
                    'inline-flex min-h-8 items-center gap-1.5 rounded-ctl px-3 text-[13px] font-medium text-link hover:bg-surface-hover',
                    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                  )}
                  data-testid="table-afficher-plus"
                >
                  <Icon nom="chevron-bas" taille={14} />
                  Afficher {Math.min(pas, restantes)} de plus
                  <span className="font-normal text-muted">
                    ({visibles.length} sur {triees.length})
                  </span>
                </button>
              </td>
            </tr>
          </tbody>
        )}
        {pied && triees.length > 0 && (
          <tfoot>
            <tr data-testid="table-pied">
              {colonnes.map((c) => (
                <td
                  key={c.cle}
                  className={cx(
                    'sticky bottom-0 border-t border-line-strong bg-surface py-2.5 font-semibold tabular-nums',
                    padX,
                    ALIGN[c.alignement ?? 'gauche'],
                    c.secondaire && 'col-secondaire',
                    c.tertiaire && 'col-tertiaire',
                  )}
                >
                  {pied[c.cle] ?? null}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
