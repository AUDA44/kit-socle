import { joursFeries } from '@core/calendar/holidays';
import { DecorTheme } from '@core/themes';
import { LayoutDashboard } from 'lucide-react';

/** Définition minimale d'un module ; enrichie par la tâche S01 (voir docs/socle/ARCHITECTURE.md). */
export interface ModuleMinimal {
  id: string;
  nom: string;
}

// Écran provisoire du socle : la tâche S01 le remplace par la coquille complète construite depuis le registre.
export function App({ modules, decor = 'aucun' }: { modules: readonly ModuleMinimal[]; decor?: 'aucun' | 'halos' }) {
  const annee = new Date().getFullYear();
  return (
    <>
      <DecorTheme decor={decor} />
      <main className="relative z-[1] mx-auto max-w-3xl p-8">
        <section className="surface p-6">
          <h1 className="text-2xl font-semibold" data-testid="app-title">
            <LayoutDashboard aria-hidden className="mr-2 inline h-6 w-6" />
            Socle prêt
          </h1>
          <p className="mt-2 text-muted">
            {modules.length} module(s) enregistré(s) · {joursFeries(annee).length} jours fériés calculés pour {annee}.
          </p>
        </section>
      </main>
    </>
  );
}
