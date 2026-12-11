import { cx } from './cx';
import { useMotionReduite } from './useMotionReduite';

export type VarianteSquelette = 'lignes' | 'carte' | 'tableau';

export interface SqueletteProps {
  variante?: VarianteSquelette;
  /** Nombre de lignes (variantes `lignes` et `tableau`). */
  lignes?: number;
  /** Nombre de colonnes (variante `tableau`). */
  colonnes?: number;
  /** Annonce lue par les lecteurs d'écran. */
  libelle?: string;
  className?: string;
  'data-testid'?: string;
}

/** Blocs de chargement ; l'animation est coupée en mouvement réduit. */
export function Squelette({
  variante = 'lignes',
  lignes = 3,
  colonnes = 4,
  libelle = 'Chargement en cours',
  className,
  ...reste
}: SqueletteProps) {
  const reduit = useMotionReduite();
  const bloc = cx('rounded-md bg-surface-2', !reduit && 'animate-pulse');
  const indices = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);
  const largeurs = ['w-full', 'w-11/12', 'w-4/5', 'w-2/3'];

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={libelle}
      data-testid={reste['data-testid'] ?? 'squelette'}
      data-variante={variante}
      className={cx(variante === 'carte' && 'rounded-card border border-line bg-surface p-5', className)}
    >
      {variante === 'lignes' && (
        <div className="flex flex-col gap-3">
          {indices(lignes).map((i) => (
            <div key={i} className={cx(bloc, 'h-4', largeurs[i % largeurs.length])} />
          ))}
        </div>
      )}
      {variante === 'carte' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className={cx(bloc, 'h-10 w-10 flex-none rounded-full')} />
            <div className="flex flex-1 flex-col gap-2">
              <div className={cx(bloc, 'h-4 w-1/2')} />
              <div className={cx(bloc, 'h-3 w-1/3')} />
            </div>
          </div>
          <div className={cx(bloc, 'h-20 w-full')} />
        </div>
      )}
      {variante === 'tableau' && (
        <div className="flex flex-col gap-2.5">
          {indices(lignes + 1).map((l) => (
            <div key={l} className="flex gap-4">
              {indices(colonnes).map((c) => (
                <div key={c} className={cx(bloc, 'flex-1', l === 0 ? 'h-5' : 'h-4')} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
