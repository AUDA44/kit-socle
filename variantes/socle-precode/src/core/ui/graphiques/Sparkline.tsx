import { motion } from 'framer-motion';
import { useId } from 'react';
import { cx } from '../cx';
import { useMotionReduite } from '../useMotionReduite';
import { formaterNombre } from './theme';

export interface SparklineProps {
  valeurs: readonly number[];
  /** Libellé accessible ; sinon une description de l'évolution est générée. */
  libelle?: string;
  largeur?: number;
  hauteur?: number;
  /** Couleur CSS (variable du thème) ; par défaut l'accent. */
  couleur?: string;
  /** Remplit l'aire sous la courbe. */
  aire?: boolean;
  className?: string;
}

/** Mini-courbe sans axes (tracé SVG léger, sans Recharts) ; ne rend rien sans donnée. */
export function Sparkline({
  valeurs,
  libelle,
  largeur = 96,
  hauteur = 28,
  couleur = 'var(--accent)',
  aire = true,
  className,
}: SparklineProps) {
  const reduit = useMotionReduite();
  const idDegrade = useId();
  const pts = valeurs.filter((v) => Number.isFinite(v));
  if (pts.length === 0) return null;
  const marge = 3;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const ecart = max - min || 1;
  const pasX = pts.length > 1 ? (largeur - 2 * marge) / (pts.length - 1) : 0;
  const coord = pts.map(
    (v, i) => [pts.length > 1 ? marge + i * pasX : largeur / 2, marge + (1 - (v - min) / ecart) * (hauteur - 2 * marge)] as const,
  );
  const trace = coord.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [xFin, yFin] = coord[coord.length - 1]!;
  const description = libelle ?? `Évolution de ${formaterNombre(pts[0])} à ${formaterNombre(pts[pts.length - 1])}`;
  return (
    <svg
      width={largeur}
      height={hauteur}
      viewBox={`0 0 ${largeur} ${hauteur}`}
      role="img"
      aria-label={description}
      className={cx('flex-none overflow-visible', className)}
    >
      <defs>
        <linearGradient id={idDegrade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={couleur} stopOpacity={0.28} />
          <stop offset="100%" stopColor={couleur} stopOpacity={0} />
        </linearGradient>
      </defs>
      {aire && pts.length > 1 && (
        <path
          d={`${trace} L${xFin.toFixed(1)} ${hauteur} L${coord[0]![0].toFixed(1)} ${hauteur} Z`}
          fill={`url(#${idDegrade})`}
          stroke="none"
        />
      )}
      {pts.length > 1 && (
        <motion.path
          d={trace}
          fill="none"
          stroke={couleur}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduit ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: reduit ? 0 : 0.7, ease: [0.2, 0.8, 0.2, 1] }}
        />
      )}
      <circle cx={xFin} cy={yFin} r={2.5} fill={couleur} />
    </svg>
  );
}
