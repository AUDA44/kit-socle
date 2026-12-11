import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '@core/ui';
import { ThemeProvider } from '../ThemeProvider';
import { Vitrine } from './Vitrine';

describe('vitrine de la bibliothèque (S11)', () => {
  afterEach(() => cleanup());

  it('affiche chaque famille de composants ensemble, sans erreur', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <Vitrine />
        </ToastProvider>
      </ThemeProvider>,
    );
    const page = screen.getByTestId('page-vitrine');
    for (const titre of [
      'Boutons et actions',
      'Saisie',
      'Indicateurs',
      'Graphiques',
      'Données',
      'Historique d’une fiche',
      'Gantt',
      'Grille de charge',
      'Feuille de temps',
      'Assistant',
      'Fonds animés',
    ])
      expect(within(page).getAllByText(new RegExp(titre)).length).toBeGreaterThan(0);
    expect(screen.getByRole('table', { name: 'Parc de matériel' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Planning du parc' })).toBeTruthy();
    expect(screen.getByRole('grid', { name: 'Charge de l’équipe' })).toBeTruthy();
    expect(screen.getByRole('grid', { name: 'Feuille de temps de l’équipe' })).toBeTruthy();
  });

  it('change le thème en aperçu, sans l’enregistrer', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <Vitrine />
        </ToastProvider>
      </ThemeProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Thème \(aperçu/), { target: { value: 'glassy' } });
    expect(document.documentElement.dataset.theme).toBe('glassy');
  });
});
