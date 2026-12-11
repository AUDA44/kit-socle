import '@/testRegistre';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '@core/ui';
import { ContexteShellReact } from '../contexte';
import { ThemeProvider } from '../ThemeProvider';
import { EcranPerformance } from './Performance';

const SHELL = { fil: 'DEMO-2026', presentation: false, basculerPresentation: () => undefined, refRecherche: createRef<HTMLInputElement>() };

const rendre = () =>
  render(
    <ThemeProvider>
      <ContexteShellReact.Provider value={SHELL}>
        <ToastProvider>
          <EcranPerformance />
        </ToastProvider>
      </ContexteShellReact.Provider>
    </ThemeProvider>,
  );

describe('écran de mesure de la performance ', () => {
  afterEach(() => cleanup());

  it('2 000 lignes générées, rendu fenêtré : seules les lignes visibles sont dans le DOM', () => {
    rendre();
    const lignes = screen.getAllByTestId('perf-ligne');
    expect(lignes.length).toBeGreaterThan(5);
    expect(lignes.length).toBeLessThan(40);
    expect(screen.getByRole('table').getAttribute('aria-rowcount')).toBe('2001');
    expect(lignes[0]?.textContent).toContain('PERF-0001');
  });

  it('filtre : résultat chiffré ; aucun résultat dit', () => {
    rendre();
    fireEvent.change(screen.getByTestId('perf-filtre'), { target: { value: '42' } });
    expect(screen.getByTestId('perf-resultat').textContent).toMatch(/^\d+ lignes sur 2\s000$/);
    for (const l of screen.getAllByTestId('perf-ligne')) expect(l.textContent).toContain('42');
    fireEvent.change(screen.getByTestId('perf-filtre'), { target: { value: 'introuvable' } });
    expect(screen.queryAllByTestId('perf-ligne')).toHaveLength(0);
    expect(screen.getByText('Aucune ligne ne contient « introuvable ».')).toBeTruthy();
  });

  it('tri par colonne : croissant puis décroissant (aria-sort)', () => {
    rendre();
    fireEvent.click(screen.getByTestId('perf-tri-ref'));
    expect(screen.getByTestId('perf-tri-ref').closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    fireEvent.click(screen.getByTestId('perf-tri-ref'));
    expect(screen.getByTestId('perf-tri-ref').closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect(screen.getAllByTestId('perf-ligne')[0]?.textContent).toContain('PERF-2000');
  });
});
