import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { useMotionReduite } from '../useMotionReduite';
import { nombreOuNull, useSeriesMasquees, type DonneeGraphique, type PropsGraphiqueCommunes, type SerieGraphique } from './commun';
import { CadreGraphique, InfoBulle, LegendeCliquable } from './CadreGraphique';
import { couleurSerie, formaterCompact, formaterNombre, MARGES_GRAPHIQUE, STYLE_AXE, STYLE_CURSEUR, STYLE_GRILLE } from './theme';

export interface GraphiqueBarresProps extends PropsGraphiqueCommunes {
  donnees: readonly DonneeGraphique[];
  /** Champ des données porté par l'axe des catégories. */
  cleX: string;
  series: readonly SerieGraphique[];
  /** Sens des barres : colonnes (`verticale`) ou barres couchées (`horizontale`). */
  orientation?: 'verticale' | 'horizontale';
  empile?: boolean;
  libelleX?: string;
  formatX?: (valeur: string) => string;
  legende?: boolean;
}

/** Barres groupées ou empilées, verticales ou horizontales ; clic sur une barre = sélection. */
export function GraphiqueBarres({
  donnees,
  cleX,
  series,
  orientation = 'verticale',
  empile = false,
  libelleX = 'Catégorie',
  formatX,
  legende,
  titre,
  titreMasque,
  hauteur,
  taille,
  messageVide,
  unite,
  formatValeur,
  onSelection,
  className,
  ...reste
}: GraphiqueBarresProps) {
  const reduit = useMotionReduite();
  const { masquees, basculer } = useSeriesMasquees();
  const elements = series.map((s, i) => ({ cle: s.cle, libelle: s.libelle, couleur: s.couleur ?? couleurSerie(i) }));
  const visibles = elements.filter((e) => !masquees.has(e.cle));
  const vide = donnees.length === 0 || series.length === 0 || donnees.every((d) => series.every((s) => nombreOuNull(d[s.cle]) === null));
  const format = (v: number) => (formatValeur ? formatValeur(v) : formaterNombre(v, unite));
  const couche = orientation === 'horizontale';
  const cursor = { ...STYLE_CURSEUR, stroke: undefined };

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
        entetes: [libelleX, ...series.map((s) => s.libelle)],
        lignes: donnees.map((d) => [
          formatX ? formatX(String(d[cleX] ?? '')) : String(d[cleX] ?? ''),
          ...series.map((s) => {
            const n = nombreOuNull(d[s.cle]);
            return n === null ? '—' : format(n);
          }),
        ]),
      }}
    >
      <BarChart data={donnees as DonneeGraphique[]} layout={couche ? 'vertical' : 'horizontal'} margin={MARGES_GRAPHIQUE}>
        <CartesianGrid horizontal={!couche} vertical={couche} {...STYLE_GRILLE} />
        {couche ? (
          <>
            <XAxis type="number" {...STYLE_AXE} axisLine={false} tickFormatter={(v: number) => formaterCompact(v)} />
            <YAxis type="category" dataKey={cleX} {...STYLE_AXE} width={96} tickFormatter={formatX} />
          </>
        ) : (
          <>
            <XAxis type="category" dataKey={cleX} {...STYLE_AXE} tickFormatter={formatX} />
            <YAxis type="number" {...STYLE_AXE} axisLine={false} width={46} tickFormatter={(v: number) => formaterCompact(v)} />
          </>
        )}
        <Tooltip
          cursor={cursor}
          content={
            <InfoBulle
              unite={unite}
              formatValeur={formatValeur}
              formatLibelle={formatX}
              libelles={Object.fromEntries(series.map((s) => [s.cle, s.libelle]))}
            />
          }
        />
        {visibles.map((e) => (
          <Bar
            key={e.cle}
            dataKey={e.cle}
            name={e.libelle}
            fill={e.couleur}
            stackId={empile ? 'pile' : undefined}
            radius={empile ? 0 : couche ? [0, 4, 4, 0] : [4, 4, 0, 0]}
            maxBarSize={48}
            isAnimationActive={!reduit}
            style={onSelection ? { cursor: 'pointer' } : undefined}
            onClick={(_: unknown, index: number) => {
              const d = donnees[index];
              if (d && onSelection)
                onSelection({ categorie: String(d[cleX] ?? ''), serie: e.cle, valeur: nombreOuNull(d[e.cle]), donnee: d });
            }}
          />
        ))}
      </BarChart>
    </CadreGraphique>
  );
}
