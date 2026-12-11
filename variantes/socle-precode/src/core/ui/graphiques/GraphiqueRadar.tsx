import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Tooltip } from 'recharts';
import { useMotionReduite } from '../useMotionReduite';
import { nombreOuNull, useSeriesMasquees, type DonneeGraphique, type PropsGraphiqueCommunes, type SerieGraphique } from './commun';
import { CadreGraphique, InfoBulle, LegendeCliquable, PointCliquable } from './CadreGraphique';
import { couleurSerie, formaterNombre } from './theme';

export interface GraphiqueRadarProps extends PropsGraphiqueCommunes {
  donnees: readonly DonneeGraphique[];
  /** Champ des données qui nomme chaque axe du radar. */
  cleAxe: string;
  series: readonly SerieGraphique[];
  /** Borne haute de l'échelle ; sinon calculée sur les données. */
  max?: number;
  libelleAxe?: string;
  legende?: boolean;
}

/** Radar multi-séries ; clic sur un sommet = sélection. */
export function GraphiqueRadar({
  donnees,
  cleAxe,
  series,
  max,
  libelleAxe = 'Axe',
  legende,
  titre,
  titreMasque,
  hauteur = 300,
  taille,
  messageVide,
  unite,
  formatValeur,
  onSelection,
  className,
  ...reste
}: GraphiqueRadarProps) {
  const reduit = useMotionReduite();
  const { masquees, basculer } = useSeriesMasquees();
  const elements = series.map((s, i) => ({ cle: s.cle, libelle: s.libelle, couleur: s.couleur ?? couleurSerie(i) }));
  const visibles = elements.filter((e) => !masquees.has(e.cle));
  const vide = donnees.length === 0 || series.length === 0 || donnees.every((d) => series.every((s) => nombreOuNull(d[s.cle]) === null));
  const format = (v: number) => (formatValeur ? formatValeur(v) : formaterNombre(v, unite));

  return (
    <CadreGraphique
      titre={titre}
      titreMasque={titreMasque}
      vide={vide}
      messageVide={messageVide}
      hauteur={hauteur}
      taille={taille}
      className={className}
      data-testid={reste['data-testid']}
      legende={
        (legende ?? series.length > 1) ? <LegendeCliquable elements={elements} masquees={masquees} onBasculer={basculer} /> : undefined
      }
      tableau={{
        entetes: [libelleAxe, ...series.map((s) => s.libelle)],
        lignes: donnees.map((d) => [
          String(d[cleAxe] ?? ''),
          ...series.map((s) => {
            const n = nombreOuNull(d[s.cle]);
            return n === null ? '—' : format(n);
          }),
        ]),
      }}
    >
      <RadarChart data={donnees as DonneeGraphique[]} outerRadius="72%">
        <PolarGrid stroke="var(--line-soft)" />
        <PolarAngleAxis dataKey={cleAxe} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} />
        <PolarRadiusAxis
          angle={90}
          domain={[0, max ?? 'auto']}
          tick={{ fill: 'var(--muted)', fontSize: 10 }}
          axisLine={false}
          tickFormatter={(v: number) => formaterNombre(v)}
        />
        <Tooltip
          content={
            <InfoBulle unite={unite} formatValeur={formatValeur} libelles={Object.fromEntries(series.map((s) => [s.cle, s.libelle]))} />
          }
        />
        {visibles.map((e) => {
          const s = series.find((x) => x.cle === e.cle)!;
          return (
            <Radar
              key={e.cle}
              dataKey={e.cle}
              name={e.libelle}
              stroke={e.couleur}
              fill={e.couleur}
              fillOpacity={0.2}
              strokeWidth={2}
              isAnimationActive={!reduit}
              dot={
                onSelection ? (
                  <PointCliquable
                    onChoisir={(d, v) =>
                      onSelection({
                        categorie: String(d[cleAxe] ?? ''),
                        serie: s.cle,
                        valeur: v ?? nombreOuNull(d[s.cle]),
                        donnee: d as DonneeGraphique,
                      })
                    }
                  />
                ) : undefined
              }
            />
          );
        })}
      </RadarChart>
    </CadreGraphique>
  );
}
