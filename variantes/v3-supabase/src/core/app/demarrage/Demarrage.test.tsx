import '@/testRegistre';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fauxSupabase } from '../../../../tests/fakes/fauxSupabase';
import { creerClientSupabase } from '@core/data/supabase/client';
import { ThemeProvider } from '@core/app/ThemeProvider';
import { definirModeDemo } from '@/demo/amorcage';
import { HandleStore, magasinMemoire } from '@core/storage/handleStore';
import { fabriqueSupabase, type DependancesDemarrage } from './acces';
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

describe('<Demarrage> (V3 · Supabase)', () => {
  beforeEach(() => {
    window.location.hash = '#/tableau-de-bord';
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    definirModeDemo(false);
    fabriqueSupabase.client = creerClientSupabase;
  });

  it('base vide → assistant → structure créée dans Supabase → application', async () => {
    const faux = fauxSupabase();
    fabriqueSupabase.client = () => faux;
    rendre();
    await screen.findByTestId('assistant-initialisation');
    fireEvent.change(screen.getByTestId('champ-code-projet'), { target: { value: 'demo 2026' } });
    fireEvent.blur(screen.getByTestId('champ-code-projet'));
    fireEvent.change(screen.getByTestId('champ-nom-projet'), { target: { value: 'Projet de démonstration' } });
    fireEvent.click(screen.getByTestId('bouton-initialiser'));
    expect((await screen.findByTestId('application')).textContent).toBe('Supabase · dossier · supabase');
  });

  it('Supabase injoignable : message, « Réessayer » relance la connexion', async () => {
    const faux = fauxSupabase();
    faux.echouer('nature', 'reseau');
    fabriqueSupabase.client = () => faux;
    rendre();
    await screen.findByTestId('ecran-choisir-dossier');
    expect(screen.getByText(/injoignable/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('bouton-choisir-dossier'));
    await screen.findByTestId('assistant-initialisation');
  });
});
