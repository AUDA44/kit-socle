import { Page } from '@core/app/Page';
import { useStockage } from '@core/app/demarrage/contexte';
import { registreActif } from '@core/registry';
import { selectionnerPret, useApp } from '@core/store';
import { Banner, Button, KpiCard } from '@core/ui';
import { useLecture } from './lecture';
import { formatHash } from './router';

/** Accueil du mode démonstration : avertissement, puis les indicateurs du jeu de démonstration chargé. */
export function DemoPage() {
  const { mode, quitterDemo } = useStockage();
  const lecture = useLecture();
  const pret = useApp(selectionnerPret);
  const indicateurs = registreActif().menu.filter((e) => e.compteur);
  return (
    <Page titre="Mode démonstration" data-testid="page-demo">
      <Banner
        ton="demo"
        titre="Mode démonstration — rien n’est enregistré"
        data-testid="bandeau-demo"
        actions={
          mode === 'demo' && (
            <Button taille="sm" onClick={quitterDemo} data-testid="quitter-demo">
              Quitter la démonstration
            </Button>
          )
        }
      >
        Les données fictives sont chargées en mémoire, sans aucun accès au dossier partagé ; fermer l’onglet les efface. Ctrl+Z annule la
        dernière modification, Ctrl+Y la rétablit.
      </Banner>
      {pret && (
        <section aria-label="Jeu de démonstration" className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-4">
          {indicateurs.map((e, i) => (
            <KpiCard
              key={e.id}
              libelle={e.libelle}
              valeur={e.compteur?.(lecture) ?? '—'}
              href={formatHash(e.chemin)}
              ordre={i}
              data-testid={`demo-${e.id}`}
            />
          ))}
          <KpiCard
            libelle="Annuaire"
            valeur={lecture.records('personnes').length}
            complement="personnes"
            ordre={indicateurs.length}
            data-testid="demo-personnes"
          />
        </section>
      )}
    </Page>
  );
}
