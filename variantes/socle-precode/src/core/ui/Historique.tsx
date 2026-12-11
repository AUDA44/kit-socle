import type { ReactNode } from 'react';
import { cx } from './cx';
import { EmptyState } from './EmptyState';
import { analyserDate, aUneHeure, grouperParJour, JOUR_INCONNU, libelleHeure } from './historiqueJours';

export interface EvenementHistorique {
  /** Date ISO (jour seul ou avec heure). */
  date: string;
  auteur: string;
  action: string;
  details?: ReactNode;
}

export interface HistoriqueProps {
  evenements: readonly EvenementHistorique[];
  /** Libellé accessible de la liste. */
  libelle?: string;
  ordre?: 'recent-en-premier' | 'ancien-en-premier';
  /** Contenu de l'état vide (par défaut : message standard). */
  vide?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

/** Frise verticale des événements d'une fiche, regroupés par jour (listes ordonnées imbriquées). */
export function Historique({
  evenements,
  libelle = 'Historique',
  ordre = 'recent-en-premier',
  vide,
  className,
  ...reste
}: HistoriqueProps) {
  if (evenements.length === 0) {
    return (
      <div className={className} data-testid={reste['data-testid']}>
        {vide ?? (
          <EmptyState titre="Aucun événement" icone="info">
            Les modifications de cette fiche apparaîtront ici.
          </EmptyState>
        )}
      </div>
    );
  }
  const groupes = grouperParJour(evenements, ordre);
  return (
    <ol aria-label={libelle} className={cx('m-0 flex list-none flex-col gap-6 p-0', className)} data-testid={reste['data-testid']}>
      {groupes.map((g) => (
        <li key={g.jour} data-jour={g.jour}>
          <h3 className="m-0 mb-3 text-[13px] font-semibold text-ink-2 first-letter:uppercase">
            {g.jour === JOUR_INCONNU ? g.libelle : <time dateTime={g.jour}>{g.libelle}</time>}
          </h3>
          <ol className="m-0 ml-1.5 flex list-none flex-col gap-4 border-l border-line p-0 pl-5">
            {g.evenements.map((e, i) => {
              const date = analyserDate(e.date);
              return (
                <li key={`${e.date}-${i}`} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent"
                  />
                  <p className="m-0 text-[13px] leading-relaxed">
                    <strong className="font-semibold">{e.auteur}</strong> {e.action}
                    {date && aUneHeure(e.date) && (
                      <>
                        {' '}
                        <time dateTime={e.date} className="text-[12px] text-muted">
                          · {libelleHeure(date)}
                        </time>
                      </>
                    )}
                  </p>
                  {e.details && <div className="mt-1 text-[13px] text-muted">{e.details}</div>}
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ol>
  );
}
