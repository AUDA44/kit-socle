import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

/**
 * Feuille de temps hebdomadaire : grille ligne × jour, saisie **par demi-journée** (0, 0,5 ou 1 j),
 * sans règle métier. L'appelant donne, pour chaque jour, ses demi-journées saisissables (`max` : 2, 1 si une demi-journée est
 * prise, 0 pour un jour férié, non travaillé ou d'absence) et leur motif ; pour chaque ligne, ses valeurs et si elle se modifie ;
 * les erreurs de la règle (plafond journalier) par jour. La feuille dessine, totalise et se pilote au clavier.
 *
 * Accessibilité : tableau `role="grid"` à un seul arrêt de tabulation (focus itinérant) sur les cases des jours ; flèches entre
 * les cases, Début / Fin (lundi, vendredi), Ctrl + Début / Fin (première, dernière ligne). Saisie : Espace ou Entrée passe à la
 * demi-journée suivante (0 → 0,5 → 1 → 0, borné par le jour), « 0 », « 5 » (0,5 j), « 1 », « + » et « − », Suppr. Chaque case
 * a un nom texte complet (ligne, jour, valeur, plafond du jour, motif) ; une case en lecture seule le dit (`aria-readonly`) ;
 * aucune information portée par la seule couleur (motifs et totaux écrits, erreurs en texte sous la grille). Une colonne de fin
 * facultative (reste à faire) contient ses propres champs, hors du focus itinérant. Sobriété : une case = une cellule et un
 * repère de deux demi-journées.
 */

/** Un jour de la feuille (du lundi au vendredi). */
export interface JourFeuilleTemps {
  id: string;
  /** Libellé court (« Lun. »). */
  libelle: string;
  /** Second libellé (« 23/11 »). */
  detail: string;
  /** Nom complet pour les lecteurs d'écran (« lundi 23 novembre »). */
  nom: string;
  /** Demi-journées saisissables ce jour (0, 1 ou 2). */
  max: number;
  /** Motif court de ce qui n'est pas saisissable (« Férié », « Congés l'après-midi »), `null` si tout l'est. */
  motif?: string | null;
}

/** Une ligne de la feuille (un projet, « Autre activité »). */
export interface LigneFeuilleTemps {
  id: string;
  /** Contenu de la colonne des libellés. */
  titre: ReactNode;
  /** Nom texte de la ligne (« PRJ-011 · Refonte du portail »). */
  libelle: string;
  /** Couleur de la pastille de la ligne (catégorie) ; `neutre` sans catégorie. */
  ton?: 'chart-1' | 'chart-2' | 'chart-3' | 'chart-4' | 'neutre';
  /** Demi-journées du lundi au vendredi. */
  valeurs: readonly number[];
  modifiable: boolean;
  /** Pourquoi la ligne est en lecture seule (dit à côté du titre et dans le nom des cases). */
  motif?: string | null;
}

export interface ColonneFinFeuilleTemps {
  titre: string;
  rendu: (ligne: LigneFeuilleTemps) => ReactNode;
}

export interface FeuilleTempsProps {
  jours: readonly JourFeuilleTemps[];
  lignes: readonly LigneFeuilleTemps[];
  /** Nom accessible de la grille (« Feuille de temps, semaine 2026-W48 »). */
  libelle: string;
  /** Nouvelle valeur d'une case (demi-journées). */
  onChanger?: (ligneId: string, jour: number, valeur: number) => void;
  /** Erreur de chaque jour (plafond journalier), `null` sinon : total du jour en erreur et message sous la grille. */
  erreursJours?: readonly (string | null)[];
  /** Capacité de la semaine (demi-journées) : total « 4 j sur 4 j » en pied. */
  capacite?: number;
  /** Colonne de fin (reste à faire), hors du focus itinérant. */
  colonneFin?: ColonneFinFeuilleTemps;
  /** Toute la feuille en lecture seule (envoi en cours). */
  desactivee?: boolean;
  /** Contenu à la place de la grille quand il n'y a aucune ligne. */
  vide?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

// ───────────────────────── Calculs (fonctions pures, testées) ─────────────────────────

/** Jours d'une quantité de demi-journées (« 0,5 j », « 1 j », « 4,5 j ») ; 0 → « 0 j ». */
export function formaterDemiJours(n: number): string {
  const j = n / 2;
  return `${Number.isInteger(j) ? String(j) : j.toFixed(1).replace('.', ',')} j`;
}

/** Valeur suivante d'une case (Espace, clic) : 0 → 1 → 2 → 0, bornée au plafond du jour. */
export function valeurSuivante(valeur: number, max: number): number {
  if (max <= 0) return 0;
  return valeur >= max ? 0 : valeur + 1;
}

/** Valeur d'une case après une touche de saisie, `null` si la touche ne saisit rien. */
export function valeurDeTouche(touche: string, valeur: number, max: number): number | null {
  const borne = (v: number) => Math.max(0, Math.min(max, v));
  switch (touche) {
    case '0':
    case 'Delete':
    case 'Backspace':
      return 0;
    case '5':
    case ',':
    case '.':
      return borne(1);
    case '1':
      return borne(2);
    case '+':
      return borne(valeur + 1);
    case '-':
      return borne(valeur - 1);
    case ' ':
    case 'Enter':
      return valeurSuivante(valeur, max);
    default:
      return null;
  }
}

/** Case voisine au clavier (ligne, jour), `null` pour une touche de déplacement sans effet. */
export function caseVoisine(
  touche: string,
  ctrl: boolean,
  position: { ligne: number; jour: number },
  bornes: { lignes: number; jours: number },
): { ligne: number; jour: number } | null {
  const borne = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  const { ligne, jour } = position;
  switch (touche) {
    case 'ArrowRight':
      return { ligne, jour: borne(jour + 1, bornes.jours) };
    case 'ArrowLeft':
      return { ligne, jour: borne(jour - 1, bornes.jours) };
    case 'ArrowDown':
      return { ligne: borne(ligne + 1, bornes.lignes), jour };
    case 'ArrowUp':
      return { ligne: borne(ligne - 1, bornes.lignes), jour };
    case 'Home':
      return ctrl ? { ligne: 0, jour } : { ligne, jour: 0 };
    case 'End':
      return ctrl ? { ligne: bornes.lignes - 1, jour } : { ligne, jour: bornes.jours - 1 };
    default:
      return null;
  }
}

/** Totaux affichés : par jour et pour la semaine (présentation ; le plafond est contrôlé par la règle de l'appelant). */
export function totauxFeuille(
  lignes: readonly Pick<LigneFeuilleTemps, 'valeurs'>[],
  nbJours: number,
): { jours: number[]; semaine: number } {
  const jours = Array.from({ length: nbJours }, (_, i) => lignes.reduce((s, l) => s + (l.valeurs[i] ?? 0), 0));
  return { jours, semaine: jours.reduce((s, v) => s + v, 0) };
}

// ───────────────────────── Composant ─────────────────────────

const VARIABLE_TON: Readonly<Record<NonNullable<LigneFeuilleTemps['ton']>, string>> = {
  'chart-1': 'var(--chart-1)',
  'chart-2': 'var(--chart-2)',
  'chart-3': 'var(--chart-3)',
  'chart-4': 'var(--chart-4)',
  neutre: 'var(--ink-3)',
};

const CLASSE_FOCUS =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';
/** Demi-journée non saisissable : hachures du thème (mêmes jetons que l'absence du plan de charge). */
const HACHURES: CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(135deg, var(--charge-absence-a) 0 5px, var(--charge-absence-b) 5px 10px)',
};

/** Repère de deux demi-journées (matin, après-midi) : pleine = saisie, vide = libre, hachurée = non saisissable. */
function Repere({ valeur, max }: { valeur: number; max: number }) {
  return (
    <span aria-hidden="true" className="flex w-9 gap-[3px]">
      {[0, 1].map((i) => {
        const bloquee = i >= max;
        const pleine = !bloquee && i < valeur;
        return (
          <span
            key={i}
            className={cx(
              'h-[6px] flex-1 rounded-full transition-colors duration-150 motion-reduce:transition-none',
              pleine ? 'bg-accent' : bloquee ? '' : 'bg-surface-2 ring-1 ring-inset ring-line',
            )}
            style={bloquee ? HACHURES : undefined}
          />
        );
      })}
    </span>
  );
}

/** Feuille de temps (voir l'en-tête du fichier). */
export function FeuilleTemps({
  jours,
  lignes,
  libelle,
  onChanger,
  erreursJours = [],
  capacite,
  colonneFin,
  desactivee = false,
  vide,
  className,
  ...reste
}: FeuilleTempsProps) {
  const id = useId();
  const racine = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<{ ligne: number; jour: number }>({ ligne: 0, jour: 0 });
  const aFocaliser = useRef(false);
  const totaux = useMemo(() => totauxFeuille(lignes, jours.length), [lignes, jours.length]);
  const position = {
    ligne: Math.min(focus.ligne, Math.max(0, lignes.length - 1)),
    jour: Math.min(focus.jour, Math.max(0, jours.length - 1)),
  };

  useEffect(() => {
    if (!aFocaliser.current) return;
    aFocaliser.current = false;
    racine.current?.querySelector<HTMLElement>(`[data-case="${position.ligne}|${position.jour}"]`)?.focus();
  });

  const editable = (l: LigneFeuilleTemps, j: JourFeuilleTemps) => !desactivee && l.modifiable && j.max > 0 && onChanger !== undefined;

  const surTouche = (e: KeyboardEvent<HTMLElement>, iLigne: number, iJour: number) => {
    const ligne = lignes[iLigne];
    const jour = jours[iJour];
    if (!ligne || !jour) return;
    const voisine = caseVoisine(
      e.key,
      e.ctrlKey || e.metaKey,
      { ligne: iLigne, jour: iJour },
      { lignes: lignes.length, jours: jours.length },
    );
    if (voisine) {
      e.preventDefault();
      setFocus(voisine);
      aFocaliser.current = true;
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const valeur = ligne.valeurs[iJour] ?? 0;
    const nouvelle = valeurDeTouche(e.key, valeur, jour.max);
    if (nouvelle === null) return;
    e.preventDefault();
    if (editable(ligne, jour) && nouvelle !== valeur) onChanger?.(ligne.id, iJour, nouvelle);
  };

  if (lignes.length === 0)
    return (
      <div className={className} data-testid={reste['data-testid'] ?? 'feuille-temps'}>
        {vide ?? <p className="px-4 py-8 text-center text-[13px] text-muted">Aucune ligne à afficher.</p>}
      </div>
    );

  const erreurs = erreursJours
    .map((e, i) => ({ e, i }))
    .filter((x): x is { e: string; i: number } => typeof x.e === 'string' && x.e !== '');
  const depasse = capacite !== undefined && totaux.semaine > capacite;

  return (
    <div ref={racine} className={cx('flex flex-col', className)} data-testid={reste['data-testid'] ?? 'feuille-temps'}>
      <p id={`${id}-aide`} className="sr-only">
        {`${libelle} : ${lignes.length} ligne${lignes.length > 1 ? 's' : ''}, du ${jours[0]?.nom ?? ''} au ${jours[jours.length - 1]?.nom ?? ''}.`}{' '}
        Flèches : case voisine ; Espace ou Entrée : demi-journée suivante (0, 0,5 j, 1 j) ; touches 0, 5 (0,5 j) et 1 ; plus et moins ;
        Suppr : effacer.
      </p>
      <div className="overflow-x-auto">
        <table
          role="grid"
          aria-label={libelle}
          aria-describedby={`${id}-aide`}
          aria-rowcount={lignes.length + 2}
          className="w-full table-fixed border-separate border-spacing-0 text-[13px]"
          // Colonne Projet d'au moins 11rem (référence, titre sur deux lignes, prévu) : en dessous, la feuille défile.
          style={{ minWidth: `${11 + (jours.length + 1) * 4.5 + (colonneFin ? 7 : 0)}rem` }}
        >
          <colgroup>
            <col />
            {jours.map((j) => (
              <col key={j.id} style={{ width: '4.5rem' }} />
            ))}
            <col style={{ width: '4.5rem' }} />
            {colonneFin && <col style={{ width: '7rem' }} />}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="border-b border-line px-3 pb-2 text-left align-bottom text-[12px] font-medium text-muted">
                Projet
              </th>
              {jours.map((j) => (
                <th
                  key={j.id}
                  scope="col"
                  aria-label={j.motif ? `${j.nom} : ${j.motif}` : j.nom}
                  title={j.motif ?? undefined}
                  className="border-b border-line px-1 pb-2 text-center align-bottom font-medium"
                  data-jour={j.id}
                >
                  <span className="block text-[12px] leading-4 text-ink-2">{j.libelle}</span>
                  <span className="block text-[11px] leading-4 text-muted tabular-nums">{j.detail}</span>
                  <span
                    className={cx('line-clamp-2 block min-h-8 text-[11px] leading-4', j.motif ? 'text-ink-2' : 'text-transparent')}
                    aria-hidden="true"
                  >
                    {j.motif ?? '·'}
                  </span>
                </th>
              ))}
              <th
                scope="col"
                className="w-[5rem] border-b border-line px-2 pb-2 text-right align-bottom text-[12px] font-medium text-muted"
              >
                Total
              </th>
              {colonneFin && (
                <th
                  scope="col"
                  className="w-[8.5rem] border-b border-line px-2 pb-2 text-right align-bottom text-[12px] font-medium text-muted"
                >
                  {colonneFin.titre}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {lignes.map((ligne, iLigne) => {
              const total = ligne.valeurs.reduce((s, v) => s + v, 0);
              return (
                <tr
                  key={ligne.id}
                  aria-rowindex={iLigne + 2}
                  data-testid={`feuille-ligne-${ligne.id}`}
                  data-lecture-seule={ligne.modifiable ? undefined : ''}
                >
                  <th scope="row" className="border-b border-line px-3 py-2 text-left align-middle font-normal">
                    <span className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: VARIABLE_TON[ligne.ton ?? 'neutre'] }}
                      />
                      <span className="min-w-0">
                        {ligne.titre}
                        {ligne.motif && <span className="block text-[12px] text-muted">{ligne.motif}</span>}
                      </span>
                    </span>
                  </th>
                  {jours.map((jour, iJour) => {
                    const valeur = ligne.valeurs[iJour] ?? 0;
                    const modif = editable(ligne, jour);
                    const actif = position.ligne === iLigne && position.jour === iJour;
                    const plafond = jour.max === 0 ? 'aucune saisie' : `${formaterDemiJours(jour.max)} au plus`;
                    const nom = `${ligne.libelle}, ${jour.nom} : ${formaterDemiJours(valeur)} (${plafond}${jour.motif ? `, ${jour.motif}` : ''})${
                      modif ? '' : ligne.motif ? `. Lecture seule : ${ligne.motif}` : '. Lecture seule'
                    }`;
                    return (
                      <td
                        key={jour.id}
                        role="gridcell"
                        tabIndex={actif ? 0 : -1}
                        aria-readonly={modif ? undefined : true}
                        aria-label={nom}
                        data-case={`${iLigne}|${iJour}`}
                        data-valeur={valeur}
                        data-testid={`feuille-case-${ligne.id}-${iJour}`}
                        className={cx(
                          'border-b border-line px-1 py-2 text-center align-middle',
                          modif ? 'cursor-pointer hover:bg-surface-hover' : 'text-muted',
                          erreursJours[iJour] && valeur > 0 && 'bg-danger-bg',
                          CLASSE_FOCUS,
                        )}
                        style={jour.max === 0 ? HACHURES : undefined}
                        onFocus={() => setFocus({ ligne: iLigne, jour: iJour })}
                        onClick={() => {
                          setFocus({ ligne: iLigne, jour: iJour });
                          if (modif) onChanger?.(ligne.id, iJour, valeurSuivante(valeur, jour.max));
                        }}
                        onKeyDown={(e) => surTouche(e, iLigne, iJour)}
                      >
                        <span className="inline-flex flex-col items-center gap-1">
                          <span
                            className={cx(
                              'font-mono text-[13px] tabular-nums leading-4',
                              valeur > 0 ? 'font-semibold text-ink' : 'text-muted',
                            )}
                          >
                            {jour.max === 0 && valeur === 0
                              ? '—'
                              : valeur === 0
                                ? '0'
                                : valeur === 1
                                  ? '0,5'
                                  : String(valeur / 2).replace('.', ',')}
                          </span>
                          {jour.max > 0 && <Repere valeur={valeur} max={jour.max} />}
                        </span>
                      </td>
                    );
                  })}
                  <td
                    className="border-b border-line px-2 py-2 text-right align-middle font-mono tabular-nums text-ink-2"
                    data-testid={`feuille-total-${ligne.id}`}
                  >
                    {formaterDemiJours(total)}
                  </td>
                  {colonneFin && <td className="border-b border-line px-2 py-1.5 text-right align-middle">{colonneFin.rendu(ligne)}</td>}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr aria-rowindex={lignes.length + 2}>
              <th scope="row" className="px-3 pt-2.5 text-left text-[12px] font-semibold text-ink-2">
                Total du jour
              </th>
              {jours.map((jour, i) => {
                const t = totaux.jours[i] ?? 0;
                const enErreur = Boolean(erreursJours[i]);
                return (
                  <td
                    key={jour.id}
                    className={cx(
                      'px-1 pt-2.5 text-center font-mono text-[12px] font-semibold tabular-nums',
                      enErreur ? 'text-danger' : 'text-ink-2',
                    )}
                    data-testid={`feuille-total-jour-${i}`}
                    data-erreur={enErreur ? '' : undefined}
                  >
                    {formaterDemiJours(t)}
                    {enErreur && <span className="sr-only"> : dépassement</span>}
                  </td>
                );
              })}
              <td
                className={cx(
                  'px-2 pt-2.5 text-right font-mono text-[12px] font-semibold tabular-nums',
                  depasse ? 'text-danger' : 'text-ink',
                )}
                data-testid="feuille-total-semaine"
              >
                {formaterDemiJours(totaux.semaine)}
                {capacite !== undefined && (
                  <span className="block text-[11px] font-normal text-muted">sur {formaterDemiJours(capacite)}</span>
                )}
              </td>
              {colonneFin && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
      {erreurs.length > 0 && (
        <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 px-3 text-[13px] text-danger" role="alert" data-testid="feuille-erreurs">
          {erreurs.map(({ e, i }) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
