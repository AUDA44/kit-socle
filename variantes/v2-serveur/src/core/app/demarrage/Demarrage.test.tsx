import '@/testRegistre';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { construireApp } from '../../../../server/app';
import { ouvrirBase } from '../../../../server/base';
import { fetchVers } from '../../../../server/fetchInject';
import { ThemeProvider } from '@core/app/ThemeProvider';
import { definirModeDemo } from '@/demo/amorcage';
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

const deps: DependancesDemarrage = {
  fenetre: {},
  magasin: new HandleStore(magasinMemoire({})),
  maintenant: () => '2026-10-19T08:00:00.000Z',
};

function rendre() {
  render(
    <ThemeProvider>
      <Demarrage dependances={deps}>
        <Contenu />
      </Demarrage>
    </ThemeProvider>,
  );
}

describe('<Demarrage> (V2 · serveur)', () => {
  beforeEach(() => {
    window.location.hash = '#/tableau-de-bord';
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    definirModeDemo(false);
    vi.unstubAllGlobals();
  });

  it('serveur vide → assistant → structure créée sur le serveur → application', async () => {
    vi.stubGlobal('fetch', fetchVers(construireApp({ db: ouvrirBase(':memory:') })));
    rendre();
    await screen.findByTestId('assistant-initialisation');
    fireEvent.change(screen.getByTestId('champ-code-projet'), { target: { value: 'demo 2026' } });
    fireEvent.blur(screen.getByTestId('champ-code-projet'));
    fireEvent.change(screen.getByTestId('champ-nom-projet'), { target: { value: 'Projet de démonstration' } });
    fireEvent.click(screen.getByTestId('bouton-initialiser'));
    expect((await screen.findByTestId('application')).textContent).toBe('Serveur de l’application · dossier · http');
  });

  it('serveur injoignable : message, « Réessayer » relance la connexion', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('réseau')));
    rendre();
    await screen.findByTestId('ecran-choisir-dossier');
    expect(screen.getByText(/injoignable/)).toBeTruthy();
    vi.stubGlobal('fetch', fetchVers(construireApp({ db: ouvrirBase(':memory:') })));
    fireEvent.click(screen.getByTestId('bouton-choisir-dossier'));
    await screen.findByTestId('assistant-initialisation');
  });
});
