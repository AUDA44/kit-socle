import { motion } from 'framer-motion';
import { useMotionReduite as useReducedMotion } from './useMotionReduite';
import { cx } from './cx';

export interface RingProps {
  /** Valeur 0–100. */
  valeur: number;
  taille?: number;
  epaisseur?: number;
  libelle: string;
  /** Classe de trait (ex. `stroke-accent`). */
  couleur?: string;
  className?: string;
}

/** Anneau d'avancement avec pourcentage au centre. */
export function Ring({ valeur, taille = 76, epaisseur = 9, libelle, couleur = 'stroke-accent', className }: RingProps) {
  const reduit = useReducedMotion();
  const v = Math.max(0, Math.min(100, Number.isFinite(valeur) ? valeur : 0));
  const r = (taille - epaisseur) / 2 - 1;
  const c = 2 * Math.PI * r;
  const plein = (v / 100) * c;
  const centre = taille / 2;
  const texte = `${Math.round(v)} %`;
  return (
    <svg
      width={taille}
      height={taille}
      viewBox={`0 0 ${taille} ${taille}`}
      role="img"
      aria-label={`${libelle} ${texte}`}
      className={cx('flex-none', className)}
    >
      <circle cx={centre} cy={centre} r={r} fill="none" className="stroke-track" strokeWidth={epaisseur} />
      <motion.circle
        cx={centre}
        cy={centre}
        r={r}
        fill="none"
        className={couleur}
        strokeWidth={epaisseur}
        strokeLinecap="round"
        transform={`rotate(-90 ${centre} ${centre})`}
        strokeDasharray={`${c} ${c}`}
        initial={reduit ? false : { strokeDashoffset: c }}
        animate={{ strokeDashoffset: c - plein }}
        transition={{ duration: reduit ? 0 : 0.7, ease: [0.2, 0.8, 0.2, 1] }}
      />
      <text
        x={centre}
        y={centre + taille * 0.07}
        textAnchor="middle"
        className="fill-ink font-semibold"
        style={{ fontSize: Math.round(taille * 0.21) }}
      >
        {texte}
      </text>
    </svg>
  );
}
