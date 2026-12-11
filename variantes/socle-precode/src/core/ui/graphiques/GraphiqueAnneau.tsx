import { Cell, Pie, PieChart, Tooltip } from 'recharts';
import { useMotionReduite } from '../useMotionReduite';
import { useSeriesMasquees, type PropsGraphiqueCommunes } from './commun';
import { CadreGraphique, InfoBulle, LegendeCliquable } from './CadreGraphique';
import { couleurSerie, formaterNombre, formaterPourcentage } from './theme';

export interface PartAnneau {
  libelle: string;
  valeur: number;
  couleur?: string;
}

export interface GraphiqueAnneauProps extends PropsGraphiqueCommunes {
  parts: readonly PartAnneau[];
  /** Libellé sous le total affiché au centre. */
  libelleTotal?: string;
}

/** Anneau de répartition avec le total au centre ; clic sur une part = sélection ; légende cliquable. */
export function GraphiqueAnneau({
  parts,
  libelleTotal = 'Total',
  titre,
  titreMasque,
  hauteur = 260,
  taille,
  messageVide,
  unite,
  formatValeur,
  onSelection,
  className,
  ...reste
}: GraphiqueAnneauProps) {
  const reduit = useMotionReduite();
  const { masquees, basculer } = useSeriesMasquees();
  const valides = parts
    .map((p, i) => ({ ...p, couleur: p.couleur ?? couleurSerie(i) }))
    .filter((p) => Number.isFinite(p.valeur) && p.valeur > 0);
  const visibles = valides.filter((p) => !masquees.has(p.libelle));
  const total = visibles.reduce((somme, p) => somme + p.valeur, 0);
  const totalComplet = valides.reduce((somme, p) => somme + p.valeur, 0);
  const format = (v: number) => (formatValeur ? formatValeur(v) : formaterNombre(v, unite));
  const part = (v: number, base: number) => (base > 0 ? formaterPourcentage((v / base) * 100) : '');

  return (
    <CadreGraphique
      titre={titre}
      titreMasque={titreMasque}
      vide={valides.length === 0}
      messageVide={messageVide}
      hauteur={hauteur}
      taille={taille}
      className={className}
      data-testid={reste['data-testid']}
      legende={
        <LegendeCliquable
          elements={valides.map((p) => ({ cle: p.libelle, libelle: p.libelle, couleur: p.couleur }))}
          masquees={masquees}
          onBasculer={basculer}
        />
      }
      superposition={
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{format(total)}</span>
          <span className="text-[12px] text-muted">{libelleTotal}</span>
        </div>
      }
      tableau={{
        entetes: ['Part', 'Valeur', 'Proportion'],
        lignes: valides.map((p) => [p.libelle, format(p.valeur), part(p.valeur, totalComplet)]),
      }}
    >
      <PieChart>
        <Tooltip
          content={
            <InfoBulle
              unite={unite}
              formatValeur={formatValeur}
              detail={(e) => (typeof e.value === 'number' ? part(e.value, total) : undefined)}
            />
          }
        />
        <Pie
          data={visibles}
          dataKey="valeur"
          nameKey="libelle"
          innerRadius="62%"
          outerRadius="92%"
          paddingAngle={visibles.length > 1 ? 2 : 0}
          stroke="var(--surface)"
          strokeWidth={2}
          isAnimationActive={!reduit}
          style={onSelection ? { cursor: 'pointer' } : undefined}
          onClick={(_: unknown, index: number) => {
            const p = visibles[index];
            if (p && onSelection) onSelection({ categorie: p.libelle, valeur: p.valeur });
          }}
        >
          {visibles.map((p) => (
            <Cell key={p.libelle} fill={p.couleur} />
          ))}
        </Pie>
      </PieChart>
    </CadreGraphique>
  );
}
