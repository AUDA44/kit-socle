import '@/testRegistre';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fabriqueFauxDossier, type OptionsFauxDossier } from '../../../../tests/fakes/fauxDossier';
import { ThemeProvider } from '@core/app/ThemeProvider';
import { definirModeDemo } from '@/demo/amorcage';
import type { RepertoireFsa } from '@core/storage/fsaAdapter';
import { HandleStore, magasinMemoire } from '@core/storage/handleStore';
import type { DependancesDemarrage } from './acces';
import { useStockage } from './contexte';
import { Demarrage } from './Demarrage';

function Contenu() {
  const { nom, mode, adapter } = useStockage();
  return (
    <p data-testid="application">
      {nom} · {mode} · {adapter.kind}
    </p>
  );
}

function rendre(deps: DependancesDemarrage) {
  render(
    <ThemeProvider>
      <Demarrage dependances={deps}>
        <Contenu />
      </Demarrage>
    </ThemeProvider>,
  );
}

function dependances(racine?: RepertoireFsa, memorise?: RepertoireFsa): DependancesDemarrage {
  return {
    fenetre: racine ? { showDirectoryPicker: async () => racine } : {},
    magasin: new HandleStore(magasinMemoire(memorise ? { racine: memorise } : {})),
    maintenant: () => '2026-10-19T08:00:00.000Z',
  };
}

const dossier = (o?: OptionsFauxDossier) => fabriqueFauxDossier().creerRacine({ nom: 'Application-équipe', ...o });

describe('<Demarrage>', () => {
  beforeEach(() => {
    window.location.hash = '#/tableau-de-bord';
  });
  afterEach(() => {
    cleanup();
    definirModeDemo(false);
  });

  it('navigateur incompatible : message et lien vers la démonstration', async () => {
    rendre(dependances());
    await screen.findByTestId('ecran-incompatible');
    expect(screen.getByText(/Edge ou Chrome/)).toBeTruthy();
    expect(screen.getByTestId('lien-demo').getAttribute('href')).toBe('#/demo');
  });

  it('choisir un dossier vide → assistant (validation) → structure créée → application', async () => {
    const racine = dossier();
    rendre(dependances(racine));
    fireEvent.click(await screen.findByTestId('bouton-choisir-dossier'));
    await screen.findByTestId('assistant-initialisation');
    expect(screen.getByText('Dossier : Application-équipe')).toBeTruthy();

    fireEvent.click(screen.getByTestId('bouton-initialiser'));
    expect(screen.getByText('Le code du projet est obligatoire.')).toBeTruthy();
    expect(screen.getByText('Le nom du projet est obligatoire.')).toBeTruthy();

    fireEvent.change(screen.getByTestId('champ-code-projet'), { target: { value: 'demo 2026' } });
    fireEvent.blur(screen.getByTestId('champ-code-projet'));
    expect((screen.getByTestId('champ-code-projet') as HTMLInputElement).value).toBe('DEMO-2026');
    expect(screen.getByTestId('fichiers-a-creer').textContent).toContain('projets/DEMO-2026/personnes.json');
    fireEvent.change(screen.getByTestId('champ-nom-projet'), { target: { value: 'Projet de démonstration' } });
    fireEvent.click(screen.getByTestId('bouton-initialiser'));

    expect((await screen.findByTestId('application')).textContent).toBe('Application-équipe · dossier · fsa');
    expect(racine.instantane()['projets.json']).toContain('"code": "DEMO-2026"');
  });

  it('dossier mémorisé sans permission : bandeau « Cliquez pour autoriser », puis application', async () => {
    const racine = dossier({ permission: 'prompt', fichiers: { 'projets.json': '{}' } });
    rendre(dependances(racine, racine));
    expect((await screen.findByTestId('bandeau-autoriser')).textContent).toContain('Cliquez pour autoriser l’accès au dossier');
    fireEvent.click(screen.getByTestId('bouton-autoriser'));
    await screen.findByTestId('application');
  });

  it('permission refusée : message, et possibilité de choisir un autre dossier', async () => {
    const racine = dossier({ permission: 'prompt', reponseDemande: 'denied' });
    rendre(dependances(racine, racine));
    fireEvent.click(await screen.findByTestId('bouton-autoriser'));
    expect((await screen.findByTestId('erreur-demarrage')).textContent).toContain('refusé');
    fireEvent.click(screen.getByText('Choisir un autre dossier'));
    await screen.findByTestId('ecran-choisir-dossier');
  });

  it('#/demo : stockage mémoire initialisé, sans sélecteur de dossier', async () => {
    window.location.hash = '#/demo';
    rendre(dependances());
    expect((await screen.findByTestId('application')).textContent).toBe('Démonstration · demo · memory');
  });
});
