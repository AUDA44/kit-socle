import { useId } from 'react';
import { cx } from '../cx';
import { EmptyState } from '../EmptyState';
import { nombreOuNull, type PropsGraphiqueCommunes } from './commun';
import { formaterNombre } from './theme';

export interface CelluleChaleur {
  ligne: string;
  colonne: string;
  valeur: number | null;
}

export interface CarteChaleurProps extends Pick<
  PropsGraphiqueCommunes,
  'titre' | 'titreMasque' | 'messageVide' | 'unite' | 'formatValeur' | 'onSelection' | 'className' | 'data-testid'
> {
  /** Étiquettes des lignes (ex. jours de la semaine), dans l'ordre d'affichage. */
  lignes: readonly string[];
  /** Étiquettes des colonnes (ex. semaines ou catégories). */
  colonnes: readonly string[];
  cellules: readonly CelluleChaleur[];
  /** Intitulé de la colonne des lignes (en-tête lu par les lecteurs d'écran). */
  libelleLignes?: string;
}

/** Part d'accent (12 à 92 %) selon la valeur relative au maximum. */
function intensite(valeur: number, max: number): number {
  return max > 0 ? Math.round(12 + (Math.max(0, valeur) / max) * 80) : 12;
}

/** Carte de chaleur : grille accessible (vrai tableau, sans Recharts) ; clic sur une cellule = sélection. */
export function CarteChaleur({
  lignes,
  colonnes,
  cellules,
  libelleLignes = 'Ligne',
  titre,
  titreMasque,
  messageVide = 'Aucune donnée à afficher pour le moment.',
  unite,
  formatValeur,
  onSelection,
  className,
  ...reste
}: CarteChaleurProps) {
  const idTitre = useId();
  const index = new Map<string, number | null>();
  for (const c of cellules) index.set(`${c.ligne}\u0000${c.colonne}`, nombreOuNull(c.valeur));
  const valeurs = [...index.values()].filter((v): v is number => v !== null);
  const vide = lignes.length === 0 || colonnes.length === 0 || valeurs.length === 0;
  const max = Math.max(0, ...valeurs);
  const format = (v: number) => (formatValeur ? formatValeur(v) : formaterNombre(v, unite));

  return (
    <figure className={cx('m-0 flex min-w-0 flex-col gap-2', className)} aria-labelledby={idTitre} data-testid={reste['data-testid']}>
      <figcaption id={idTitre} className={titreMasque ? 'sr-only' : 'text-[13px] font-medium text-ink-3'}>
        {titre}
      </figcaption>
      {vide ? (
        <EmptyState titre="Aucune donnée" icone="info" className="py-8" data-testid="graphique-vide">
          {messageVide}
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-1 text-[12px]" aria-label={`Carte de chaleur : ${titre}`}>
              <thead>
                <tr>
                  <th scope="col" className="sr-only">
                    {libelleLignes}
                  </th>
                  {colonnes.map((col) => (
                    <th key={col} scope="col" className="px-1 pb-0.5 text-center font-normal text-muted">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lignes.map((ligne) => (
                  <tr key={ligne}>
                    <th scope="row" className="whitespace-nowrap pr-2 text-right font-normal text-muted">
                      {ligne}
                    </th>
                    {colonnes.map((col) => {
                      const v = index.get(`${ligne}\u0000${col}`) ?? null;
                      const texte = v === null ? 'Pas de donnée' : format(v);
                      const pct = v === null ? 0 : intensite(v, max);
                      const style =
                        v === null
                          ? { background: 'var(--surface-2)' }
                          : { background: `color-mix(in srgb, var(--accent) ${pct}%, var(--surface))` };
                      const classes = 'block h-7 min-w-7 w-full rounded-[6px] border border-line-soft';
                      return (
                        <td key={col} className="p-0">
                          {onSelection && v !== null ? (
                            <button
                              type="button"
                              className={cx(
                                classes,
                                'cursor-pointer p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                              )}
                              style={style}
                              data-intensite={pct}
                              title={`${ligne} · ${col} : ${texte}`}
                              onClick={() => onSelection({ categorie: col, serie: ligne, valeur: v })}
                            >
                              <span className="sr-only">{`${ligne}, ${col} : ${texte}`}</span>
                            </button>
                          ) : (
                            <span className={classes} style={style} data-intensite={pct} title={`${ligne} · ${col} : ${texte}`}>
                              <span className="sr-only">{texte}</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted" aria-hidden="true">
            <span>Moins</span>
            <span
              className="h-2 w-24 rounded-full border border-line-soft"
              style={{ background: 'linear-gradient(to right, color-mix(in srgb, var(--accent) 12%, var(--surface)), var(--accent))' }}
            />
            <span>Plus</span>
          </div>
        </>
      )}
    </figure>
  );
}
