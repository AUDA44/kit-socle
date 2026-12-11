import '@/testRegistre';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '@core/ui';
import { Shell, type ShellProps } from './Shell';
import { cleMenuPlie } from './menuPliable';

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

const donnees: ShellProps['donnees'] = {
  projet: { code: 'DEMO-2026', nom: 'Démonstration' },
  projets: [{ code: 'DEMO-2026', nom: 'Démonstration' }],
  synchro: { etat: 'demo', libelle: 'Démonstration' },
  utilisateur: { nom: 'Responsable Démo', role: 'Administrateur', login: 'admin.demo' },
  aujourdHui: '2026-11-22',
};

function rendre(nomRoute: string) {
  const props = { donnees, presentation: false, onChoisirProjet: () => {}, onDeconnexion: () => {}, children: null };
  const coquille = (nom: string) => (
    <ToastProvider>
      <Shell route={{ nom }} {...props} />
    </ToastProvider>
  );
  const r = render(coquille(nomRoute));
  return { ...r, aller: (nom: string) => r.rerender(coquille(nom)) };
}

describe('Shell : sections pliables du menu', () => {
  const origine = Object.getOwnPropertyDescriptor(window, 'localStorage');
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: stockageMemoire(), configurable: true });
  });
  afterEach(() => {
    cleanup();
    if (origine) Object.defineProperty(window, 'localStorage', origine);
  });

  it('en-tête de section = bouton déplié par défaut (aria-expanded, aria-controls), sans icône ; Accueil sans en-tête', () => {
    rendre('accueil');
    const entete = screen.getByTestId('section-Données');
    expect(entete.tagName).toBe('BUTTON');
    expect(entete.getAttribute('aria-expanded')).toBe('true');
    expect(entete.textContent).toBe('Données');
    expect(entete.querySelector('svg')).toBeNull();
    const liste = document.getElementById(entete.getAttribute('aria-controls')!);
    expect(liste?.contains(screen.getByTestId('nav-admin'))).toBe(true);
    expect(screen.queryByTestId('section-Accueil')).toBeNull();
    expect(screen.getByTestId('nav-accueil')).toBeTruthy();
  });

  it('plier retire les entrées du DOM, garde la cible aria-controls et mémorise ; déplier les rend', () => {
    rendre('accueil');
    const entete = screen.getByTestId('section-Données');
    fireEvent.click(entete);
    expect(entete.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('nav-admin')).toBeNull();
    expect(document.getElementById(entete.getAttribute('aria-controls')!)?.hasAttribute('hidden')).toBe(true);
    expect(localStorage.getItem(cleMenuPlie('admin.demo'))).toBe('["Données"]');
    fireEvent.click(entete);
    expect(screen.getByTestId('nav-admin')).toBeTruthy();
    expect(localStorage.getItem(cleMenuPlie('admin.demo'))).toBeNull();
  });

  it('état relu au chargement, mais la section de l’écran courant est dépliée à l’arrivée', () => {
    localStorage.setItem(cleMenuPlie('admin.demo'), JSON.stringify(['Données']));
    const { aller } = rendre('accueil');
    expect(screen.getByTestId('section-Données').getAttribute('aria-expanded')).toBe('false');
    aller('admin');
    expect(screen.getByTestId('section-Données').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('nav-admin').getAttribute('aria-current')).toBe('page');
  });

  it('menu réduit : en-tête réduit, nom en info-bulle et pour les lecteurs d’écran', () => {
    rendre('accueil');
    fireEvent.click(screen.getByTestId('basculer-menu'));
    const entete = screen.getByTestId('section-Données');
    expect(entete.getAttribute('title')).toBe('Données (replier)');
    expect(entete.querySelector('.sr-only')?.textContent).toBe('Données');
    fireEvent.click(entete);
    expect(entete.getAttribute('title')).toBe('Données (déplier)');
  });
});
