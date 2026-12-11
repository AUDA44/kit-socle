import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';
import { cx } from '../cx';
import { EmptyState } from '../EmptyState';
import type { TailleFixe } from './commun';
import { CLASSES_INFOBULLE, formaterNombre } from './theme';

export interface TableauAccessible {
  entetes: string[];
  lignes: Array<Array<string | number>>;
}

export interface CadreGraphiqueProps {
  titre: string;
  titreMasque?: boolean;
  vide: boolean;
  messageVide?: string;
  hauteur?: number;
  /** Largeur maximale du tracé (jauge). */
  largeurMax?: number;
  taille?: TailleFixe;
  legende?: ReactNode;
  tableau: TableauAccessible;
  /** Contenu superposé au centre du tracé (total d'un anneau, valeur d'une jauge). */
  superposition?: ReactNode;
  className?: string;
  'data-testid'?: string;
  /** Le graphique Recharts, sans largeur ni hauteur. */
  children: ReactElement;
}

/** Figure accessible : titre, tracé masqué aux lecteurs d'écran, légende et tableau des données. */
export function CadreGraphique({
  titre,
  titreMasque = false,
  vide,
  messageVide = 'Aucune donnée à afficher pour le moment.',
  hauteur = 280,
  largeurMax,
  taille,
  legende,
  tableau,
  superposition,
  className,
  children,
  ...reste
}: CadreGraphiqueProps) {
  const h = taille?.hauteur ?? hauteur;
  const idTitre = useId();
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
          <div
            aria-hidden="true"
            className="relative mx-auto w-full min-w-0"
            style={{ height: h, maxWidth: taille ? taille.largeur : largeurMax }}
            data-testid="graphique-trace"
          >
            {taille ? (
              cloneElement(children, { width: taille.largeur, height: taille.hauteur })
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {children}
              </ResponsiveContainer>
            )}
            {superposition && <div className="pointer-events-none absolute inset-0 flex items-center justify-center">{superposition}</div>}
          </div>
          {legende}
          <table className="sr-only" aria-label={`Données : ${titre}`}>
            <thead>
              <tr>
                {tableau.entetes.map((entete) => (
                  <th key={entete} scope="col">
                    {entete}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableau.lignes.map((ligne, i) => (
                <tr key={i}>
                  {ligne.map((cellule, j) =>
                    j === 0 ? (
                      <th key={j} scope="row">
                        {cellule}
                      </th>
                    ) : (
                      <td key={j}>{cellule}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}

export interface ElementLegende {
  cle: string;
  libelle: string;
  couleur: string;
}

/** Légende dont chaque entrée est un bouton qui masque ou affiche la série. */
export function LegendeCliquable({
  elements,
  masquees,
  onBasculer,
}: {
  elements: readonly ElementLegende[];
  masquees: ReadonlySet<string>;
  onBasculer: (cle: string) => void;
}) {
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-x-2 gap-y-1 p-0" aria-label="Légende : cliquer pour masquer ou afficher">
      {elements.map((e) => (
        <li key={e.cle}>
          <button
            type="button"
            aria-pressed={!masquees.has(e.cle)}
            onClick={() => onBasculer(e.cle)}
            className="inline-flex items-center gap-1.5 rounded-ctl border-0 bg-transparent px-1.5 py-0.5 text-[12px] text-ink-3 hover:bg-surface-hover aria-[pressed=false]:line-through aria-[pressed=false]:opacity-50"
          >
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: e.couleur }} />
            {e.libelle}
          </button>
        </li>
      ))}
    </ul>
  );
}

interface EntreeInfoBulle {
  name?: string | number;
  value?: unknown;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

export interface InfoBulleProps {
  /** Injectés par Recharts. */
  active?: boolean;
  payload?: EntreeInfoBulle[];
  label?: string | number;
  unite?: string;
  formatValeur?: (valeur: number) => string;
  formatLibelle?: (libelle: string) => string;
  /** Ligne complémentaire sous une valeur (part en %, taux de conversion…). */
  detail?: (entree: EntreeInfoBulle) => string | undefined;
  /** Libellés de séries à substituer au nom Recharts (clé → libellé). */
  libelles?: Record<string, string>;
}

/** Info-bulle thémée : libellé de l'abscisse puis une ligne par série, valeurs au format français. */
export function InfoBulle({ active, payload, label, unite, formatValeur, formatLibelle, detail, libelles }: InfoBulleProps) {
  if (!active || !payload || payload.length === 0) return null;
  const titre = label !== undefined && label !== '' ? String(label) : undefined;
  return (
    <div className={CLASSES_INFOBULLE} role="status">
      {titre !== undefined && <div className="mb-1 font-semibold">{formatLibelle ? formatLibelle(titre) : titre}</div>}
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {payload.map((e, i) => {
          const nom = libelles?.[String(e.dataKey)] ?? (e.name !== undefined ? String(e.name) : String(e.dataKey ?? ''));
          const n = typeof e.value === 'number' ? e.value : null;
          const complement = detail?.(e);
          return (
            <li key={`${String(e.dataKey)}-${i}`} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 flex-none rounded-sm"
                style={{ background: e.color ?? (e.payload?.fill as string | undefined) }}
              />
              <span className="text-ink-3">{nom}</span>
              <span className="ml-auto pl-3 font-semibold tabular-nums">
                {n === null ? formaterNombre(e.value as string | undefined) : formatValeur ? formatValeur(n) : formaterNombre(n, unite)}
              </span>
              {complement && <span className="text-muted tabular-nums">{complement}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Donnée d'origine : Recharts l'enveloppe dans `payload` pour les radars (coordonnées + donnée). */
function donneeOrigine(payload: unknown): Record<string, unknown> {
  const brut = (payload ?? {}) as Record<string, unknown>;
  const interne = brut.payload;
  return interne && typeof interne === 'object' ? (interne as Record<string, unknown>) : brut;
}

/** Point cliquable pour les courbes et radars (sert de `dot` Recharts, cloné avec cx / cy / payload). */
export function PointCliquable({
  cx: x,
  cy: y,
  stroke,
  fill,
  payload,
  value,
  onChoisir,
}: {
  cx?: number;
  cy?: number;
  stroke?: string;
  fill?: string;
  payload?: unknown;
  value?: unknown;
  onChoisir: (donnee: Record<string, unknown>, valeur: number | null) => void;
}) {
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const valeur = Array.isArray(value) ? (value[value.length - 1] as unknown) : value;
  return (
    <circle
      cx={x}
      cy={y}
      r={4.5}
      fill={stroke ?? fill}
      stroke="var(--surface)"
      strokeWidth={1.5}
      style={{ cursor: 'pointer' }}
      data-testid="point-cliquable"
      onClick={() => onChoisir(donneeOrigine(payload), typeof valeur === 'number' ? valeur : null)}
    />
  );
}
