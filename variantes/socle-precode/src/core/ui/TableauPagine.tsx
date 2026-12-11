import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { cx } from './cx';
import { Icon } from './Icon';
import type { ColonneTable } from './Table';
import {
  ariaSort,
  filtrerLignes,
  formaterNombre,
  libellePlage,
  paginer,
  sensSuivant,
  trierLignes,
  type EtatTri,
  type ValeurTri,
} from './logiqueTableau';

export interface ColonneTableauPagine<T> extends ColonneTable<T> {
  /** Colonne triable (bouton dans l'en-tête, `aria-sort`). */
  triable?: boolean;
  /** Valeur comparée au tri et cherchée par la recherche ; par défaut `ligne[cle]`. */
  valeurTri?: (ligne: T) => ValeurTri;
}

export interface TableauPagineProps<T> {
  colonnes: ReadonlyArray<ColonneTableauPagine<T>>;
  lignes: readonly T[];
  cleLigne: (ligne: T) => string;
  /** Légende accessible (masquée visuellement). */
  legende: string;
  vide?: ReactNode;
  /** Tailles de page proposées (défaut : 10, 25, 50, 100). */
  taillesPage?: readonly number[];
  tailleInitiale?: number;
  triInitial?: EtatTri | null;
  /** Première colonne figée à gauche pendant le défilement horizontal. */
  premiereColonneFigee?: boolean;
  /** Recherche texte (champ au-dessus du tableau). */
  recherchable?: boolean;
  libelleRecherche?: string;
  /** Texte cherché pour une ligne ; par défaut, les valeurs des colonnes. */
  texteLigne?: (ligne: T) => string;
  /** Active la sélection (case par ligne + « tout sélectionner » de la page). */
  selectionnable?: boolean;
  /** Sélection contrôlée (clés de ligne) ; sans elle, l'état est interne. */
  selection?: ReadonlySet<string>;
  onSelectionChange?: (cles: Set<string>) => void;
  /** Libellé accessible de la case d'une ligne. */
  libelleLigne?: (ligne: T) => string;
  /** Hauteur maximale du cadre défilant (en-têtes collants), ex. « 60vh ». */
  hauteurMax?: string;
  className?: string;
  'data-testid'?: string;
}

const ALIGN = { gauche: 'text-left', droite: 'text-right', centre: 'text-center' } as const;
const TAILLES_DEFAUT = [10, 25, 50, 100] as const;

function valeurColonne<T>(c: ColonneTableauPagine<T>, ligne: T): ValeurTri {
  if (c.valeurTri) return c.valeurTri(ligne);
  const v = (ligne as Record<string, unknown>)[c.cle];
  return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v instanceof Date ? v : undefined;
}

function textePourRecherche(v: ValeurTri): string {
  if (v === null || v === undefined) return '';
  return v instanceof Date ? v.toLocaleDateString('fr-FR') : String(v);
}

/** Tableau pour les longues listes : tri, recherche, pagination, sélection et première colonne figée en option. */
export function TableauPagine<T>({
  colonnes,
  lignes,
  cleLigne,
  legende,
  vide,
  taillesPage = TAILLES_DEFAUT,
  tailleInitiale,
  triInitial = null,
  premiereColonneFigee = false,
  recherchable = false,
  libelleRecherche = 'Rechercher dans le tableau',
  texteLigne,
  selectionnable = false,
  selection,
  onSelectionChange,
  libelleLigne,
  hauteurMax,
  className,
  ...reste
}: TableauPagineProps<T>) {
  const id = useId();
  const [tri, setTri] = useState<EtatTri | null>(triInitial);
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(tailleInitiale ?? taillesPage[1] ?? taillesPage[0] ?? 25);
  const [recherche, setRecherche] = useState('');
  const [selectionInterne, setSelectionInterne] = useState<ReadonlySet<string>>(new Set());
  const caseTout = useRef<HTMLInputElement>(null);

  const selectionActive = selection ?? selectionInterne;

  const filtrees = useMemo(() => {
    if (!recherchable || recherche.trim() === '') return lignes;
    const texte = texteLigne ?? ((l: T) => colonnes.map((c) => textePourRecherche(valeurColonne(c, l))).join(' '));
    return filtrerLignes(lignes, recherche, texte);
  }, [lignes, recherche, recherchable, texteLigne, colonnes]);

  const triees = useMemo(() => {
    const colonne = tri ? colonnes.find((c) => c.cle === tri.cle) : undefined;
    if (!tri || !colonne) return filtrees;
    return trierLignes(filtrees, (l) => valeurColonne(colonne, l), tri.sens);
  }, [filtrees, tri, colonnes]);

  const pagination = useMemo(() => paginer(triees, page, taille), [triees, page, taille]);
  const clesPage = useMemo(() => pagination.lignes.map(cleLigne), [pagination.lignes, cleLigne]);

  const nbSelectionnesPage = clesPage.filter((c) => selectionActive.has(c)).length;
  const toutePage = clesPage.length > 0 && nbSelectionnesPage === clesPage.length;
  const partielle = nbSelectionnesPage > 0 && !toutePage;

  useEffect(() => {
    if (caseTout.current) caseTout.current.indeterminate = partielle;
  }, [partielle]);

  const changerSelection = (suivante: Set<string>) => {
    if (selection === undefined) setSelectionInterne(suivante);
    onSelectionChange?.(suivante);
  };
  const basculerLigne = (cle: string) => {
    const suivante = new Set(selectionActive);
    if (suivante.has(cle)) suivante.delete(cle);
    else suivante.add(cle);
    changerSelection(suivante);
  };
  const basculerPage = () => {
    const suivante = new Set(selectionActive);
    for (const c of clesPage) {
      if (toutePage) suivante.delete(c);
      else suivante.add(c);
    }
    changerSelection(suivante);
  };

  const fige = (index: number) => premiereColonneFigee && index === 0;
  const decalageFige = selectionnable ? 'left-10' : 'left-0';
  const nbSel = selectionActive.size;

  return (
    <div className={cx('flex flex-col', className)} data-testid={reste['data-testid']}>
      {(recherchable || selectionnable) && (
        <div className="flex flex-wrap items-center gap-3 pb-3">
          {recherchable && (
            <label className="relative inline-flex items-center">
              <span className="sr-only">{libelleRecherche}</span>
              <Icon nom="recherche" taille={16} className="pointer-events-none absolute left-3 text-muted" />
              <input
                type="search"
                value={recherche}
                placeholder="Rechercher…"
                onChange={(e) => {
                  setRecherche(e.target.value);
                  setPage(1);
                }}
                className="min-h-[34px] w-64 max-w-full rounded-ctl border border-line-input bg-surface pl-9 pr-3 text-[13px] text-ink placeholder:text-muted"
              />
            </label>
          )}
          {selectionnable && (
            <p className="m-0 text-[13px] text-muted" role="status" data-testid="compteur-selection">
              {nbSel === 0
                ? 'Aucune ligne sélectionnée'
                : `${formaterNombre(nbSel)} ligne${nbSel > 1 ? 's' : ''} sélectionnée${nbSel > 1 ? 's' : ''}`}
            </p>
          )}
        </div>
      )}

      <div className="overflow-auto rounded-card border border-line" style={hauteurMax ? { maxHeight: hauteurMax } : undefined}>
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">{legende}</caption>
          <thead>
            <tr>
              {selectionnable && (
                <th scope="col" className="sticky left-0 top-0 z-[3] w-10 border-b border-line bg-surface px-3 py-2.5 text-center">
                  <input
                    ref={caseTout}
                    type="checkbox"
                    checked={toutePage}
                    disabled={clesPage.length === 0}
                    onChange={basculerPage}
                    aria-label="Sélectionner toutes les lignes de la page"
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </th>
              )}
              {colonnes.map((c, i) => (
                <th
                  key={c.cle}
                  scope="col"
                  aria-sort={c.triable ? ariaSort(tri, c.cle) : undefined}
                  className={cx(
                    'sticky top-0 whitespace-nowrap border-b border-line bg-[var(--surface-opaque,var(--surface))] px-3 py-2.5 text-[12px] font-medium text-muted',
                    fige(i) ? `${decalageFige} z-[3]` : 'z-[2]',
                    ALIGN[c.alignement ?? 'gauche'],
                  )}
                  style={c.largeur !== undefined ? { width: c.largeur } : undefined}
                >
                  {c.triable ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTri(sensSuivant(tri, c.cle));
                        setPage(1);
                      }}
                      className="inline-flex items-center gap-1 rounded-sm bg-transparent p-0 text-inherit font-medium hover:text-ink"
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
          <tbody>
            {pagination.lignes.length === 0 && (
              <tr>
                <td colSpan={colonnes.length + (selectionnable ? 1 : 0)} className="px-3 py-8 text-center text-muted">
                  {vide ?? 'Aucun résultat.'}
                </td>
              </tr>
            )}
            {pagination.lignes.map((l) => {
              const cle = cleLigne(l);
              const choisie = selectionActive.has(cle);
              const fond = choisie ? 'bg-accent-soft' : 'bg-surface';
              return (
                <tr
                  key={cle}
                  data-selected={choisie ? 'true' : undefined}
                  className={cx('border-b border-line-soft hover:bg-surface-hover', choisie && 'bg-accent-soft')}
                >
                  {selectionnable && (
                    <td className={cx('sticky left-0 z-[1] w-10 px-3 py-2.5 text-center', fond)}>
                      <input
                        type="checkbox"
                        checked={choisie}
                        onChange={() => basculerLigne(cle)}
                        aria-label={libelleLigne ? libelleLigne(l) : `Sélectionner la ligne ${cle}`}
                        className="h-4 w-4 accent-[var(--accent)]"
                      />
                    </td>
                  )}
                  {colonnes.map((c, i) => (
                    <td
                      key={c.cle}
                      className={cx(
                        'px-3 py-2.5 align-middle',
                        ALIGN[c.alignement ?? 'gauche'],
                        c.mono && 'font-mono',
                        fige(i) && `sticky ${decalageFige} z-[1] ${fond}`,
                      )}
                    >
                      {c.rendu(l)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 text-[13px] text-muted">
        <label className="inline-flex items-center gap-2" htmlFor={`${id}-taille`}>
          Lignes par page
          <select
            id={`${id}-taille`}
            value={taille}
            onChange={(e) => {
              setTaille(Number(e.target.value));
              setPage(1);
            }}
            className="min-h-[34px] rounded-ctl border border-line-input bg-surface px-2 text-[13px] text-ink"
          >
            {taillesPage.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <p className="m-0" aria-live="polite" data-testid="plage-lignes">
          {libellePlage(pagination)}
        </p>
        <nav aria-label="Pagination" className="inline-flex items-center gap-2">
          <Button
            taille="sm"
            iconeSeule
            icone="chevron-gauche"
            aria-label="Page précédente"
            disabled={pagination.page <= 1}
            onClick={() => setPage(pagination.page - 1)}
          />
          <span>
            Page {formaterNombre(pagination.page)} sur {formaterNombre(pagination.nbPages)}
          </span>
          <Button
            taille="sm"
            iconeSeule
            icone="chevron-droite"
            aria-label="Page suivante"
            disabled={pagination.page >= pagination.nbPages}
            onClick={() => setPage(pagination.page + 1)}
          />
        </nav>
      </div>
    </div>
  );
}
