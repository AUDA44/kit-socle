import { Cell, Pie, PieChart } from 'recharts';
import { useMotionReduite } from '../useMotionReduite';
import type { PropsGraphiqueCommunes } from './commun';
import { CadreGraphique } from './CadreGraphique';
import { COULEURS_ETAT, formaterPourcentage } from './theme';

export interface SeuilJauge {
  /** Borne haute (incluse) de la tranche, sur 0–100. */
  jusqua: number;
  couleur: string;
  /** Niveau lu aux lecteurs d'écran (ex. « Critique »). */
  libelle: string;
}

/** Seuils par défaut : critique jusqu'à 50 %, attention jusqu'à 80 %, sinon satisfaisant. */
export const SEUILS_JAUGE: readonly SeuilJauge[] = [
  { jusqua: 50, couleur: COULEURS_ETAT.critique, libelle: 'Critique' },
  { jusqua: 80, couleur: COULEURS_ETAT.attention, libelle: 'Attention' },
  { jusqua: 100, couleur: COULEURS_ETAT.ok, libelle: 'Satisfaisant' },
];

export interface GraphiqueJaugeProps extends Omit<PropsGraphiqueCommunes, 'unite' | 'formatValeur'> {
  /** Valeur 0–100 ; `null` ou `undefined` : état vide. */
  valeur: number | null | undefined;
  seuils?: readonly SeuilJauge[];
  /** Libellé sous la valeur (ex. « de recette »). */
  libelle?: string;
}

/** Niveau atteint par une valeur selon les seuils (triés par borne croissante). */
export function niveauJauge(valeur: number, seuils: readonly SeuilJauge[] = SEUILS_JAUGE): SeuilJauge {
  const tries = [...seuils].sort((a, b) => a.jusqua - b.jusqua);
  return tries.find((s) => valeur <= s.jusqua) ?? tries[tries.length - 1] ?? SEUILS_JAUGE[SEUILS_JAUGE.length - 1]!;
}

/** Jauge en demi-cercle 0–100 % : la couleur suit les seuils, qui sont rappelés en bandes fines. */
export function GraphiqueJauge({
  valeur,
  seuils = SEUILS_JAUGE,
  libelle,
  titre,
  titreMasque,
  hauteur = 170,
  taille,
  messageVide,
  onSelection,
  className,
  ...reste
}: GraphiqueJaugeProps) {
  const reduit = useMotionReduite();
  const vide = valeur === null || valeur === undefined || !Number.isFinite(valeur);
  const v = vide ? 0 : Math.max(0, Math.min(100, valeur));
  const niveau = niveauJauge(v, seuils);
  const tries = [...seuils].sort((a, b) => a.jusqua - b.jusqua);
  const bandes = tries.map((s, i) => ({
    libelle: s.libelle,
    couleur: s.couleur,
    taille: Math.max(0, Math.min(100, s.jusqua) - (i === 0 ? 0 : Math.min(100, tries[i - 1]!.jusqua))),
  }));
  const donnees = [
    { nom: 'valeur', v },
    { nom: 'reste', v: 100 - v },
  ];

  return (
    <CadreGraphique
      titre={titre}
      titreMasque={titreMasque}
      vide={vide}
      messageVide={messageVide}
      hauteur={hauteur}
      largeurMax={hauteur * 2}
      taille={taille}
      className={className}
      data-testid={reste['data-testid']}
      legende={
        <ul className="m-0 flex list-none flex-wrap justify-center gap-x-3 gap-y-1 p-0 text-[12px] text-ink-3" aria-label="Seuils">
          {tries.map((s, i) => (
            <li key={s.libelle} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.couleur }} />
              {s.libelle} ({i === 0 ? '0' : tries[i - 1]!.jusqua}–{s.jusqua}&nbsp;%)
            </li>
          ))}
        </ul>
      }
      superposition={
        <div className="flex h-full w-full flex-col items-center justify-end pb-1 leading-tight">
          <span className="text-[28px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{formaterPourcentage(v)}</span>
          <span className="text-[12px] text-muted">{libelle ?? niveau.libelle}</span>
        </div>
      }
      tableau={{
        entetes: ['Indicateur', 'Valeur', 'Niveau'],
        lignes: [[titre, formaterPourcentage(v), niveau.libelle]],
      }}
    >
      <PieChart margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
        <Pie
          data={bandes}
          dataKey="taille"
          startAngle={180}
          endAngle={0}
          cy="100%"
          innerRadius="172%"
          outerRadius="180%"
          stroke="none"
          isAnimationActive={false}
        >
          {bandes.map((b) => (
            <Cell key={b.libelle} fill={b.couleur} fillOpacity={0.35} />
          ))}
        </Pie>
        <Pie
          data={donnees}
          dataKey="v"
          startAngle={180}
          endAngle={0}
          cy="100%"
          innerRadius="130%"
          outerRadius="165%"
          stroke="none"
          cornerRadius={6}
          isAnimationActive={!reduit}
          style={onSelection ? { cursor: 'pointer' } : undefined}
          onClick={(_: unknown, index: number) => {
            if (index === 0 && onSelection) onSelection({ categorie: niveau.libelle, valeur: v });
          }}
        >
          <Cell fill={niveau.couleur} />
          <Cell fill="var(--track)" />
        </Pie>
      </PieChart>
    </CadreGraphique>
  );
}
