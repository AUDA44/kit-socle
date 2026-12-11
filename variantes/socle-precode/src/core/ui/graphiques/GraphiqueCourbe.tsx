import { Area, AreaChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { useMotionReduite } from '../useMotionReduite';
import { nombreOuNull, useSeriesMasquees, type DonneeGraphique, type PropsGraphiqueCommunes, type SerieGraphique } from './commun';
import { CadreGraphique, InfoBulle, LegendeCliquable, PointCliquable } from './CadreGraphique';
import { couleurSerie, formaterCompact, formaterNombre, MARGES_GRAPHIQUE, STYLE_AXE, STYLE_CURSEUR, STYLE_GRILLE } from './theme';

export interface GraphiqueCourbeProps extends PropsGraphiqueCommunes {
  donnees: readonly DonneeGraphique[];
  /** Champ des données porté par l'axe horizontal (date, période…). */
  cleX: string;
  series: readonly SerieGraphique[];
  type?: 'courbe' | 'aire';
  /** Aires empilées (ignoré pour les courbes). */
  empile?: boolean;
  /** Intitulé de la première colonne du tableau accessible. */
  libelleX?: string;
  formatX?: (valeur: string) => string;
  /** Affiche la légende cliquable (par défaut : s'il y a plusieurs séries). */
  legende?: boolean;
}

/** Courbes ou aires multi-séries : info-bulle française, légende cliquable, clic sur un point = sélection. */
export function GraphiqueCourbe({
  donnees,
  cleX,
  series,
  type = 'courbe',
  empile = false,
  libelleX = 'Période',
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
}: GraphiqueCourbeProps) {
  const reduit = useMotionReduite();
  const { masquees, basculer } = useSeriesMasquees();
  const elements = series.map((s, i) => ({ cle: s.cle, libelle: s.libelle, couleur: s.couleur ?? couleurSerie(i) }));
  const visibles = elements.filter((e) => !masquees.has(e.cle));
  const vide = donnees.length === 0 || series.length === 0 || donnees.every((d) => series.every((s) => nombreOuNull(d[s.cle]) === null));
  const format = (v: number) => (formatValeur ? formatValeur(v) : formaterNombre(v, unite));

  const choisir = (serie: SerieGraphique, donnee: Record<string, unknown>, valeur: number | null) =>
    onSelection?.({
      categorie: String(donnee[cleX] ?? ''),
      serie: serie.cle,
      valeur: valeur ?? nombreOuNull(donnee[serie.cle]),
      donnee: donnee as DonneeGraphique,
    });

  const communs = (
    <>
      <CartesianGrid vertical={false} {...STYLE_GRILLE} />
      <XAxis dataKey={cleX} {...STYLE_AXE} tickFormatter={formatX} />
      <YAxis {...STYLE_AXE} axisLine={false} width={46} tickFormatter={(v: number) => formaterCompact(v)} />
      <Tooltip
        cursor={STYLE_CURSEUR}
        content={
          <InfoBulle
            unite={unite}
            formatValeur={formatValeur}
            formatLibelle={formatX}
            libelles={Object.fromEntries(series.map((s) => [s.cle, s.libelle]))}
          />
        }
      />
    </>
  );

  const graphique =
    type === 'aire' ? (
      <AreaChart data={donnees as DonneeGraphique[]} margin={MARGES_GRAPHIQUE}>
        {communs}
        {visibles.map((e) => {
          const s = series.find((x) => x.cle === e.cle)!;
          return (
            <Area
              key={e.cle}
              type="monotone"
              dataKey={e.cle}
              name={e.libelle}
              stackId={empile ? 'pile' : undefined}
              stroke={e.couleur}
              fill={e.couleur}
              fillOpacity={0.18}
              strokeWidth={2}
              strokeDasharray={s.trait === 'pointille' ? '5 4' : undefined}
              dot={onSelection ? <PointCliquable onChoisir={(d, v) => choisir(s, d, v)} /> : false}
              activeDot={{ r: 5 }}
              isAnimationActive={!reduit}
              connectNulls
            />
          );
        })}
      </AreaChart>
    ) : (
      <LineChart data={donnees as DonneeGraphique[]} margin={MARGES_GRAPHIQUE}>
        {communs}
        {visibles.map((e) => {
          const s = series.find((x) => x.cle === e.cle)!;
          return (
            <Line
              key={e.cle}
              type="monotone"
              dataKey={e.cle}
              name={e.libelle}
              stroke={e.couleur}
              strokeWidth={2}
              strokeDasharray={s.trait === 'pointille' ? '5 4' : undefined}
              dot={onSelection ? <PointCliquable onChoisir={(d, v) => choisir(s, d, v)} /> : false}
              activeDot={{ r: 5 }}
              isAnimationActive={!reduit}
              connectNulls
            />
          );
        })}
      </LineChart>
    );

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
      {graphique}
    </CadreGraphique>
  );
}
