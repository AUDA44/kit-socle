import type { ReactNode } from 'react';
import { routeAutorisee } from '@core/auth/permissions';
import { useSessionOptionnelle } from '@core/auth/ui/contexte';
import { Card, classesBouton, EmptyState, type NomIcone } from '@core/ui';
import { lien, routeExiste } from './router';

export interface ContenuVideProps {
  titre: string;
  icone: NomIcone;
  children?: ReactNode;
}

/** Bloc « aucune donnée » commun aux écrans tant qu'aucun projet n'est chargé. */
export function ContenuVide({ titre, icone, children }: ContenuVideProps) {
  const session = useSessionOptionnelle();
  // Hors session (écran isolé), l'import est proposé ; sinon selon le droit « import.excel ».
  const importPermis = !session || routeAutorisee(session.utilisateur, session.projet.code, 'import');
  return (
    <Card ordre={1} data-testid="contenu-vide">
      <EmptyState
        titre={titre}
        icone={icone}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {routeExiste('import') && importPermis && (
              <a href={lien({ nom: 'import' })} className={classesBouton('primaire')}>
                Importer un classeur Excel
              </a>
            )}
            <a href={lien({ nom: 'demo' })} className={classesBouton('secondaire')}>
              Ouvrir la démonstration
            </a>
          </div>
        }
      >
        {children ?? 'Aucune donnée n’est encore chargée pour ce projet. Importez vos classeurs Excel ou ouvrez la démonstration.'}
      </EmptyState>
    </Card>
  );
}
