import '@/testRegistre';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@core/app/App';
import { CLE_MODE_DEMO } from '@/demo/amorcage';
import { depotActif } from '@core/store';

/** Stockage en mémoire : le `localStorage` expérimental de Node masque celui de jsdom. */
function stockageMemoire(): Storage {
  const donnees = new Map<string, string>();
  return {
    get length() {
      return donnees.size;
    },
    clear: () => donnees.clear(),
    getItem: (cle) => donnees.get(cle) ?? null,
    key: (i) => [...donnees.keys()][i] ?? null,
    removeItem: (cle) => void donnees.delete(cle),
    setItem: (cle, valeur) => void donnees.set(cle, String(valeur)),
  };
}

describe('Administration › Apparence (S12)', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: stockageMemoire(), configurable: true });
    const session = stockageMemoire();
    session.setItem(CLE_MODE_DEMO, '1');
    Object.defineProperty(window, 'sessionStorage', { value: session, configurable: true });
    window.location.hash = '#/admin/apparence';
  });
  afterEach(() => cleanup());

  it('l’administrateur choisit un thème et un mode imposé, enregistrés pour toute l’application', async () => {
    render(<App />);
    await screen.findByTestId('gestion-apparence', {}, { timeout: 10_000 });
    expect(screen.getByTestId('onglet-admin-apparence').getAttribute('aria-current')).toBe('page');
    expect((screen.getByTestId('appliquer-apparence') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByTestId('theme-glassy'));
    fireEvent.click(screen.getByRole('radio', { name: 'Toujours sombre' }));
    // Le bouton reste désactivé tant que le dépôt n'est pas prêt (machine chargée) : un clic trop tôt serait ignoré.
    await waitFor(() => expect((screen.getByTestId('appliquer-apparence') as HTMLButtonElement).disabled).toBe(false), {
      timeout: 10_000,
    });
    fireEvent.click(screen.getByTestId('appliquer-apparence'));
    await screen.findByTestId('confirmer-apparence', {}, { timeout: 5_000 });
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirmer-appliquer-apparence'));
    });

    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('glassy'));
    expect(document.documentElement.dataset.mode).toBe('sombre');
    // Mode imposé : la bascule clair / sombre de chacun disparaît.
    expect(screen.queryByTestId('bascule-theme')).toBeNull();
    const enregistre = depotActif()
      .enCache('parametres')
      ?.records.find((d) => d.id === 'apparence');
    expect(enregistre).toMatchObject({ theme: 'glassy', mode: 'sombre', modifiePar: expect.any(String) });
    expect(window.localStorage.getItem('socle.apparence')).toContain('glassy');
  }, 30_000);

  it('« Prévisualiser pour moi » applique sans enregistrer', async () => {
    render(<App />);
    await screen.findByTestId('gestion-apparence', {}, { timeout: 10_000 });
    fireEvent.click(screen.getByTestId('theme-glassy'));
    fireEvent.click(screen.getByTestId('previsualiser-apparence'));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('glassy'));
    expect(depotActif().enCache('parametres')?.records ?? []).toEqual([]);
    expect(window.localStorage.getItem('socle.apparence')).toBeNull();
  }, 20_000);
});
