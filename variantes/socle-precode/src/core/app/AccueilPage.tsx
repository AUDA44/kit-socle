import { registreActif } from '@core/registry';
import { Card } from '@core/ui';
import { ACCROCHE_APPLICATION, NOM_APPLICATION, SOUS_TITRE_APPLICATION } from './marque';
import { Page } from './Page';

/**
 * Page d'accueil du socle (route par défaut) : contenu fourni par un module (`ModuleDefinition.accueil`, ex. tableau de bord d'un
 * module), sinon accueil générique.
 */
export function AccueilPage() {
  const modules = registreActif().modules.filter((m) => m.id !== 'socle');
  const Fourni = modules.find((m) => m.accueil)?.accueil;
  if (Fourni) return <Fourni />;
  return (
    <Page titre="Accueil" data-testid="page-accueil">
      <Card as="section" ordre={0} className="flex flex-col gap-2">
        <h2 className="m-0 text-[16px] font-semibold">Bienvenue dans {NOM_APPLICATION}</h2>
        <p className="m-0 text-[14px] text-ink-2">
          {SOUS_TITRE_APPLICATION} — {ACCROCHE_APPLICATION}
        </p>
        <p className="m-0 text-[14px] text-muted" data-testid="accueil-modules">
          {modules.length} module(s) actif(s) : {modules.map((m) => m.nom).join(', ') || 'aucun'}.
        </p>
      </Card>
    </Page>
  );
}
