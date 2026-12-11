import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CLE_THEME, initialiserModeAvantRendu, ThemeProvider, useTheme } from './ThemeProvider';

let sombre = false;
const changements = new Set<() => void>();

function Commandes() {
  const { theme, mode, definirMode, basculerTheme } = useTheme();
  return (
    <>
      <output data-testid="mode">
        {mode}/{theme}
      </output>
      <button onClick={() => definirMode('systeme')}>Système</button>
      <button onClick={() => definirMode('clair')}>Clair</button>
      <button onClick={basculerTheme}>Basculer</button>
    </>
  );
}

beforeEach(() => {
  const donnees = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (cle: string) => donnees.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => donnees.set(cle, valeur),
  });
  sombre = false;
  changements.clear();
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return sombre;
    },
    addEventListener: (_: string, callback: () => void) => changements.add(callback),
    removeEventListener: (_: string, callback: () => void) => changements.delete(callback),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('applique avant React une préférence ancienne et le mode système', () => {
  localStorage.setItem(CLE_THEME, 'sombre');
  initialiserModeAvantRendu();
  expect(document.documentElement.dataset.mode).toBe('sombre');
  localStorage.setItem(CLE_THEME, 'systeme');
  initialiserModeAvantRendu();
  expect(document.documentElement.dataset.mode).toBe('clair');
});

it('suit le système dynamiquement, conserve le choix explicite et nettoie l’écoute', () => {
  render(
    <ThemeProvider>
      <Commandes />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('mode').textContent).toBe('systeme/clair');
  act(() => {
    sombre = true;
    changements.forEach((callback) => callback());
  });
  expect(document.documentElement.dataset.mode).toBe('sombre');
  fireEvent.click(screen.getByText('Clair'));
  expect(localStorage.getItem(CLE_THEME)).toBe('clair');
  expect(changements.size).toBe(0);
  fireEvent.click(screen.getByText('Système'));
  expect(screen.getByTestId('mode').textContent).toBe('systeme/sombre');
  fireEvent.click(screen.getByText('Basculer'));
  expect(screen.getByTestId('mode').textContent).toBe('clair/clair');
  cleanup();
  expect(changements.size).toBe(0);
});
