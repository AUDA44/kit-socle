import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FiltresRepliables } from './FiltresRepliables';

afterEach(cleanup);

describe('FiltresRepliables', () => {
  it('conserve les champs et leur valeur quand on compacte puis replie les filtres', () => {
    render(
      <FiltresRepliables id="test" actifs={1}>
        <label>
          Recherche
          <input defaultValue="initial" />
        </label>
      </FiltresRepliables>,
    );
    const champ = screen.getByRole('textbox', { name: 'Recherche' });
    fireEvent.change(champ, { target: { value: 'conservé' } });
    fireEvent.click(screen.getByTestId('compacter-test'));
    expect(screen.getByTestId('compacter-test').getAttribute('aria-pressed')).toBe('true');
    const bascule = screen.getByTestId('basculer-test');
    expect(bascule.getAttribute('aria-label')).toBe('Réduire les filtres');
    expect(bascule.textContent).toBe('');
    fireEvent.click(bascule);
    expect(bascule.getAttribute('aria-expanded')).toBe('false');
    expect(bascule.textContent).toBe('Filtres');
    expect(bascule.getAttribute('aria-label')).toBe('Afficher les filtres');
    expect(document.getElementById('test')?.hidden).toBe(true);
    fireEvent.click(bascule);
    expect(screen.getByRole('textbox', { name: 'Recherche' })).toBe(champ);
    expect((champ as HTMLInputElement).value).toBe('conservé');
    expect(screen.getByText('1 actif')).toBeTruthy();
  });

  it('restaure la densité normale indépendamment des critères actifs', () => {
    render(
      <FiltresRepliables id="test" actifs={2}>
        <input aria-label="Filtre" />
      </FiltresRepliables>,
    );
    const compact = screen.getByTestId('compacter-test');
    fireEvent.click(compact);
    expect(document.getElementById('test')?.classList.contains('filtres-compacts')).toBe(true);
    fireEvent.click(compact);
    expect(compact.getAttribute('aria-pressed')).toBe('false');
    expect(document.getElementById('test')?.classList.contains('filtres-compacts')).toBe(false);
    expect(screen.getByText('2 actifs')).toBeTruthy();
  });

  it('garde les commandes principales visibles avec les filtres secondaires fermés', () => {
    render(
      <FiltresRepliables
        id="test"
        actifs={2}
        simplifie
        initialementOuvert={false}
        resume={<input aria-label="Recherche rapide" defaultValue="ticket" />}
      >
        <input aria-label="Filtre avancé" defaultValue="préservé" />
      </FiltresRepliables>,
    );
    expect(document.getElementById('test')?.hidden).toBe(true);
    expect(screen.getByRole('textbox', { name: 'Recherche rapide' })).toBeTruthy();
    expect(screen.queryByTestId('compacter-test')).toBeNull();
    expect(screen.getByTestId('basculer-test').textContent).toBe('Filtres 2');
    expect(screen.getByTestId('basculer-test').getAttribute('aria-label')).toBe('Filtres 2 : afficher');
    fireEvent.click(screen.getByTestId('basculer-test'));
    expect(screen.getByRole('textbox', { name: 'Filtre avancé' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('basculer-test'));
    expect(screen.getByRole('textbox', { name: 'Recherche rapide' })).toBeTruthy();
  });
});
