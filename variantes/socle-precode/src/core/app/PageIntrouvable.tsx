import { Page } from './Page';
import { cheminParDefaut, formatHash } from './router';
import { Card, classesBouton, EmptyState } from '@core/ui';

export function PageIntrouvable({ chemin }: { chemin: string }) {
  return (
    <Page titre="Page introuvable" data-testid="page-introuvable">
      <Card ordre={1}>
        <EmptyState
          titre="Cette adresse ne correspond à aucun écran"
          icone="introuvable"
          action={
            <a href={formatHash(cheminParDefaut())} className={classesBouton('primaire')}>
              Revenir au tableau de bord
            </a>
          }
        >
          L’adresse <span className="font-mono">#{chemin}</span> n’existe pas ou plus. Vérifiez le lien partagé.
        </EmptyState>
      </Card>
    </Page>
  );
}
