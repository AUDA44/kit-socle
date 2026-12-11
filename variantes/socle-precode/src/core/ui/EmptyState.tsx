import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type NomIcone } from './Icon';

export interface EmptyStateProps {
  titre: string;
  children?: ReactNode;
  icone?: NomIcone;
  action?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

/** État vide : icône, titre, explication et action principale. */
export function EmptyState({ titre, children, icone = 'info', action, className, ...reste }: EmptyStateProps) {
  return (
    <div
      className={cx('flex flex-col items-center justify-center gap-3 px-6 py-12 text-center', className)}
      data-testid={reste['data-testid']}
    >
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-soft-ink">
        <Icon nom={icone} taille={22} />
      </span>
      <h2 className="m-0 text-[15px] font-semibold">{titre}</h2>
      {children && <div className="max-w-md text-[13px] leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
