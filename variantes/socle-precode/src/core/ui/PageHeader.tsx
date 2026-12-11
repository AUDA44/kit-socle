import type { ReactNode } from 'react';

export interface PageHeaderProps {
  /** Fil : « projet · date ». */
  fil: ReactNode;
  titre: ReactNode;
  /** Recherche, boutons d'action… alignés à droite. */
  actions?: ReactNode;
  /** Mention affichée à droite du fil (ex. mode démonstration), sans hauteur supplémentaire. */
  mention?: ReactNode;
}

/**
 * En-tête de page commun : fil, titre 26/600, actions. Les actions restent sur la ligne du titre tant que l'en-tête mesure au
 * moins 44 rem (requête de conteneur, `socle.css` « .entete-page ») : la recherche se rétrécit d'abord, puis le titre, coupé par
 * des points de suspension (titre complet en info-bulle). En dessous, les actions passent sous le titre et vont à la ligne.
 */
export function PageHeader({ fil, titre, actions, mention }: PageHeaderProps) {
  return (
    <header className="entete-page" data-testid="page-header">
      <div className="entete-page__ligne">
        <div className="entete-page__titre">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[13px] text-muted" data-testid="page-fil">
              {fil}
            </span>
            {mention}
          </div>
          <h1
            className="m-0 truncate text-[26px] font-semibold leading-tight tracking-[-0.015em]"
            title={typeof titre === 'string' ? titre : undefined}
            data-testid="page-title"
          >
            {titre}
          </h1>
        </div>
        {actions && (
          <div className="entete-page__actions" data-testid="page-actions">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
