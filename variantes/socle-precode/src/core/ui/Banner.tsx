import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';

export type TonBanner = 'info' | 'verrou' | 'conflit' | 'demo' | 'succes' | 'danger';

const TONS: Record<TonBanner, { classes: string; icone: NomIcone }> = {
  info: { classes: 'bg-info-bg border-info-line text-info', icone: 'info' },
  verrou: { classes: 'bg-warning-bg border-warning-line text-warning', icone: 'verrou' },
  conflit: { classes: 'bg-danger-bg border-danger-line text-danger', icone: 'conflit' },
  demo: { classes: 'bg-accent-soft border-accent-soft-line text-accent-soft-ink', icone: 'presentation' },
  succes: { classes: 'bg-success-bg border-success-line text-success', icone: 'coche' },
  danger: { classes: 'bg-danger-bg border-danger-line text-danger', icone: 'alerte' },
};

export interface BannerProps {
  ton?: TonBanner;
  titre: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  onFermer?: () => void;
  className?: string;
  'data-testid'?: string;
}

/** Bandeau d'information (info, verrou, conflit, démo…) ; les conflits et erreurs sont annoncés immédiatement. */
export function Banner({ ton = 'info', titre, children, actions, onFermer, className, ...reste }: BannerProps) {
  const { classes, icone } = TONS[ton];
  const urgent = ton === 'conflit' || ton === 'danger';
  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className={cx('flex flex-wrap items-center gap-2.5 rounded-xl border px-3.5 py-3 text-[13px]', classes, className)}
      data-testid={reste['data-testid']}
    >
      <Icon nom={icone} taille={18} epaisseur={2} />
      {/* Base de 12rem (v24.1) : sur un écran étroit, les actions passent à la ligne au lieu d'écraser le texte. */}
      <div className="flex min-w-[min(100%,12rem)] flex-1 basis-48 flex-col">
        <b className="font-semibold">{titre}</b>
        {children && <span>{children}</span>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
      {onFermer && (
        <button
          type="button"
          onClick={onFermer}
          aria-label="Fermer le bandeau"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface"
        >
          <Icon nom="fermer" taille={16} epaisseur={2} />
        </button>
      )}
    </div>
  );
}
