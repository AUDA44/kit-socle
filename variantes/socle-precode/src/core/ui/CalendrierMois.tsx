import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { OptionsCalendrier } from '@core/calendar/holidays';
import { estDateValide } from '@core/calendar/dates';
import { Button } from './Button';
import { Icon } from './Icon';
import { cx } from './cx';
import { Tag } from './Tag';
import {
  NOMS_JOURS,
  aujourdhuiLocal,
  ajouterMois,
  debutMois,
  deplacerFocus,
  evenementsParJour,
  grilleMois,
  joursDeGrille,
  libelleAutres,
  libelleEvenementAccessible,
  libelleJour,
  libelleMois,
  limiterEvenements,
  type EvenementCalendrier,
} from './logiqueCalendrier';

export type { EvenementCalendrier, TonEvenement } from './logiqueCalendrier';

export interface CalendrierMoisProps {
  /** Événements à afficher ; ceux de plusieurs jours (`dateFin`) apparaissent sur chaque jour. */
  evenements?: readonly EvenementCalendrier[];
  /** Date du jour (`YYYY-MM-DD`) ; injectable pour les tests (défaut : date locale). */
  aujourdhui?: string;
  /** Mois affiché au départ : n'importe quel jour du mois (défaut : jour sélectionné, sinon aujourd'hui). */
  moisInitial?: string;
  /** Jour sélectionné (contrôlé). Sans cette prop, la sélection est gérée par le composant. */
  selection?: string | null;
  /** Affiche les numéros de semaine ISO. */
  semainesIso?: boolean;
  /** Nombre maximal d'événements affichés par jour avant « +N autres ». */
  maxEvenements?: number;
  /** Jours fériés : options du calendrier (Pentecôte, Alsace-Moselle). */
  options?: OptionsCalendrier;
  libelle?: string;
  /** Clic ou Entrée sur un jour (et sur « +N autres »). */
  onJour?: (dateIso: string) => void;
  onEvenement?: (evenement: EvenementCalendrier) => void;
  onMoisChange?: (premierJourDuMois: string) => void;
  className?: string;
  'data-testid'?: string;
}

const FOCUS_CELLULE =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';
const FOCUS_BOUTON =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus';

const TOUCHES: ReadonlyArray<string> = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];

/**
 * Calendrier mensuel français (lundi → dimanche) : grille `role="grid"` navigable au clavier
 * (flèches, Début/Fin, PageUp/PageDown = mois), jour sélectionné, week-ends et jours non ouvrés atténués.
 */
export function CalendrierMois({
  evenements = [],
  aujourdhui,
  moisInitial,
  selection,
  semainesIso = false,
  maxEvenements = 3,
  options,
  libelle = 'Calendrier',
  onJour,
  onEvenement,
  onMoisChange,
  className,
  ...reste
}: CalendrierMoisProps) {
  const id = useId();
  const racine = useRef<HTMLDivElement>(null);
  const focusAPlacer = useRef(false);
  const aujourdhuiValide = aujourdhui !== undefined && estDateValide(aujourdhui) ? aujourdhui : aujourdhuiLocal();

  const [selectionInterne, setSelectionInterne] = useState<string | null>(null);
  const [jourFocus, setJourFocus] = useState<string>(() => {
    const depart = [moisInitial, selection, aujourdhuiValide].find((d): d is string => !!d && estDateValide(d));
    return depart ?? aujourdhuiValide;
  });
  const [mois, setMois] = useState(() => debutMois(jourFocus));
  const jourSelectionne = selection !== undefined ? selection : selectionInterne;

  const semaines = useMemo(() => grilleMois(mois, options), [mois, options]);
  const parJour = useMemo(() => evenementsParJour(evenements, joursDeGrille(semaines)), [evenements, semaines]);

  // Après une navigation clavier, le focus suit le jour cible (qui peut venir d'être affiché).
  useEffect(() => {
    if (!focusAPlacer.current) return;
    focusAPlacer.current = false;
    racine.current?.querySelector<HTMLElement>(`[data-date="${jourFocus}"]`)?.focus();
  }, [jourFocus, mois]);

  const changerMois = (nouveauMois: string) => {
    if (nouveauMois === mois) return;
    setMois(nouveauMois);
    onMoisChange?.(nouveauMois);
  };

  const naviguerMois = (delta: number) => {
    const cible = ajouterMois(jourFocus, delta);
    setJourFocus(cible);
    changerMois(debutMois(cible));
  };

  const versAujourdhui = () => {
    setJourFocus(aujourdhuiValide);
    changerMois(debutMois(aujourdhuiValide));
  };

  const choisir = (date: string) => {
    setJourFocus(date);
    setSelectionInterne(date);
    onJour?.(date);
  };

  const surToucheCellule = (e: KeyboardEvent<HTMLDivElement>, date: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choisir(date);
      return;
    }
    if (!TOUCHES.includes(e.key)) return;
    e.preventDefault();
    const cible = deplacerFocus(date, e.key);
    if (!cible) return;
    focusAPlacer.current = true;
    setJourFocus(cible);
    changerMois(debutMois(cible));
  };

  const idTitre = `${id}-titre`;
  const colonnes = semainesIso ? 'grid-cols-[3rem_repeat(7,minmax(0,1fr))]' : 'grid-cols-7';

  return (
    <div ref={racine} className={cx('flex flex-col gap-3', className)} data-testid={reste['data-testid'] ?? 'calendrier-mois'}>
      <div role="group" aria-label={`Navigation du ${libelle.toLowerCase()}`} className="flex flex-wrap items-center gap-2">
        <Button
          taille="sm"
          iconeSeule
          icone="chevron-gauche"
          aria-label="Mois précédent"
          onClick={() => naviguerMois(-1)}
          data-testid="calendrier-precedent"
        />
        <Button
          taille="sm"
          iconeSeule
          icone="chevron-droite"
          aria-label="Mois suivant"
          onClick={() => naviguerMois(1)}
          data-testid="calendrier-suivant"
        />
        <h2 id={idTitre} aria-live="polite" className="m-0 min-w-40 text-[16px] font-semibold capitalize" data-testid="calendrier-titre">
          {libelleMois(mois)}
        </h2>
        <Button taille="sm" onClick={versAujourdhui} data-testid="calendrier-aujourdhui" className="ml-auto">
          Aujourd'hui
        </Button>
      </div>
      <div
        role="grid"
        aria-labelledby={idTitre}
        className="overflow-hidden rounded-card border border-line bg-surface"
        data-testid="calendrier-grille"
      >
        <div role="row" className={cx('grid border-b border-line bg-surface-2', colonnes)}>
          {semainesIso && (
            <div role="columnheader" aria-label="Semaine" className="px-1 py-2 text-center text-[12px] font-medium text-muted">
              Sem.
            </div>
          )}
          {NOMS_JOURS.map((nom) => (
            <div
              key={nom}
              role="columnheader"
              aria-label={nom}
              className="px-2 py-2 text-center text-[12px] font-medium capitalize text-muted"
            >
              <span aria-hidden="true">{nom.slice(0, 3)}.</span>
            </div>
          ))}
        </div>
        {semaines.map((semaine) => (
          <div key={semaine.lundi} role="row" className={cx('grid', colonnes)}>
            {semainesIso && (
              <div
                role="rowheader"
                aria-label={`Semaine ${semaine.numero}`}
                className="flex items-start justify-center border-t border-line-soft bg-surface-2 px-1 py-2 font-mono text-[12px] text-muted"
              >
                <span aria-hidden="true">S{String(semaine.numero).padStart(2, '0')}</span>
              </div>
            )}
            {semaine.jours.map((jour) => {
              const liste = parJour[jour.date] ?? [];
              const { visibles, restants } = limiterEvenements(liste, maxEvenements);
              const aujourdhuiJ = jour.date === aujourdhuiValide;
              const selectionne = jour.date === jourSelectionne;
              const description = [
                libelleJour(jour.date),
                aujourdhuiJ ? "aujourd'hui" : null,
                jour.ferie ? 'jour férié' : null,
                liste.length > 0 ? `${liste.length} ${liste.length > 1 ? 'événements' : 'événement'}` : null,
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <div
                  key={jour.date}
                  role="gridcell"
                  tabIndex={jour.date === jourFocus ? 0 : -1}
                  aria-selected={selectionne}
                  aria-current={aujourdhuiJ ? 'date' : undefined}
                  aria-label={description}
                  data-date={jour.date}
                  data-hors-mois={!jour.dansMois || undefined}
                  data-non-ouvre={!jour.ouvre || undefined}
                  onClick={() => choisir(jour.date)}
                  onKeyDown={(e) => surToucheCellule(e, jour.date)}
                  className={cx(
                    'flex min-h-[6rem] min-w-0 cursor-pointer flex-col gap-1 border-t border-line-soft p-1.5 text-[13px] transition-colors duration-150',
                    FOCUS_CELLULE,
                    !jour.ouvre && 'bg-surface-2',
                    selectionne ? 'bg-accent-soft' : 'hover:bg-surface-hover',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      'inline-flex h-6 min-w-6 items-center justify-center self-start rounded-full px-1',
                      jour.dansMois ? 'font-medium' : 'font-normal',
                      aujourdhuiJ ? 'bg-accent text-accent-ink' : jour.ouvre && jour.dansMois ? 'text-ink' : 'text-muted',
                    )}
                  >
                    {jour.jour}
                  </span>
                  {liste.length > 0 && (
                    <ul className="m-0 flex min-w-0 list-none flex-col gap-0.5 p-0">
                      {visibles.map((evt) => (
                        <li key={evt.id} className="min-w-0">
                          <button
                            type="button"
                            aria-label={libelleEvenementAccessible(evt)}
                            title={libelleEvenementAccessible(evt)}
                            data-evenement={evt.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEvenement?.(evt);
                            }}
                            className={cx('block w-full min-w-0 rounded-md text-left', FOCUS_BOUTON)}
                          >
                            <Tag
                              ton={evt.ton ?? 'accent'}
                              className="w-full min-w-0 items-start whitespace-normal px-1.5 text-[12px] leading-[1.3]"
                            >
                              {evt.icone && <Icon nom={evt.icone} taille={12} epaisseur={2} className="mt-[2px] flex-none" />}
                              <span className="line-clamp-2 min-w-0 whitespace-normal break-words">{evt.libelle}</span>
                            </Tag>
                          </button>
                        </li>
                      ))}
                      {restants > 0 && (
                        <li>
                          <button
                            type="button"
                            aria-label={`${libelleAutres(restants)} le ${libelleJour(jour.date)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              choisir(jour.date);
                            }}
                            className={cx('rounded-md px-1 text-[12px] font-medium text-muted hover:text-ink', FOCUS_BOUTON)}
                          >
                            {libelleAutres(restants)}
                          </button>
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
