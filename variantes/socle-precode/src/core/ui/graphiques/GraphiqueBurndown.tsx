import type { DonneeGraphique, PropsGraphiqueCommunes } from './commun';
import { GraphiqueCourbe } from './GraphiqueCourbe';

export interface PointBurndown {
  /** Libellé de l'abscisse (jour, sprint, date). */
  libelle: string;
  /** Valeur réelle ; `null` pour les jours à venir. */
  reel: number | null;
  ideal: number;
  /** Périmètre total (burnup uniquement). */
  perimetre?: number;
}

export interface GraphiqueBurndownProps extends PropsGraphiqueCommunes {
  points: readonly PointBurndown[];
  /** `burndown` : reste à faire (descend vers 0) ; `burnup` : réalisé cumulé (monte vers le périmètre). */
  mode?: 'burndown' | 'burnup';
  libelleX?: string;
}

/** Courbe idéale linéaire de `total` à 0 sur `nb` points (utile pour alimenter un burndown). */
export function courbeIdeale(total: number, nb: number): number[] {
  if (nb <= 0) return [];
  if (nb === 1) return [total];
  return Array.from({ length: nb }, (_, i) => Math.round(total * (1 - i / (nb - 1)) * 100) / 100);
}

/** Burndown (réel contre idéal) ou burnup (réalisé, idéal et périmètre). */
export function GraphiqueBurndown({ points, mode = 'burndown', libelleX = 'Jour', ...reste }: GraphiqueBurndownProps) {
  const burnup = mode === 'burnup';
  const avecPerimetre = burnup && points.some((p) => typeof p.perimetre === 'number');
  const donnees: DonneeGraphique[] = points.map((p) => ({
    libelle: p.libelle,
    reel: p.reel,
    ideal: p.ideal,
    perimetre: p.perimetre ?? null,
  }));
  return (
    <GraphiqueCourbe
      {...reste}
      donnees={donnees}
      cleX="libelle"
      libelleX={libelleX}
      legende
      series={[
        { cle: 'reel', libelle: burnup ? 'Réalisé' : 'Reste à faire' },
        { cle: 'ideal', libelle: 'Idéal', couleur: 'var(--muted)', trait: 'pointille' },
        ...(avecPerimetre ? [{ cle: 'perimetre', libelle: 'Périmètre', couleur: 'var(--av-3)', trait: 'pointille' as const }] : []),
      ]}
    />
  );
}
