import { cx } from './cx';

export interface SegmentProgression {
  valeur: number;
  /** Classe de couleur de fond (ex. `bg-ph-termine`). */
  couleur: string;
  libelle: string;
}

export interface ProgressBarProps {
  /** Valeur 0–100 (barre simple). Ignorée si `segments` est fourni. */
  valeur?: number;
  /** Barre empilée : valeurs exprimées sur `total`. */
  segments?: readonly SegmentProgression[];
  total?: number;
  libelle: string;
  couleur?: string;
  hauteur?: number;
  className?: string;
}

const borner = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));

/** Barre de progression (simple ou empilée), déployée depuis la gauche. */
export function ProgressBar({
  valeur = 0,
  segments,
  total = 100,
  libelle,
  couleur = 'bg-accent',
  hauteur = 8,
  className,
}: ProgressBarProps) {
  const piste = cx('flex w-full overflow-hidden rounded-full bg-track', className);
  if (segments) {
    const description = `${libelle} : ${segments.map((s) => `${s.libelle} ${s.valeur}`).join(', ')}`;
    return (
      <div className={piste} style={{ height: hauteur }} role="img" aria-label={description}>
        {segments.map((s, i) => (
          <div
            key={s.libelle}
            className={cx('h-full origin-left animate-grow', s.couleur)}
            style={{ width: `${borner(total > 0 ? (s.valeur / total) * 100 : 0)}%`, animationDelay: `${i * 100}ms` }}
          />
        ))}
      </div>
    );
  }
  const v = borner(valeur);
  return (
    <div
      className={piste}
      style={{ height: hauteur }}
      role="progressbar"
      aria-label={libelle}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
    >
      <div className={cx('h-full origin-left rounded-full animate-grow', couleur)} style={{ width: `${v}%` }} />
    </div>
  );
}
