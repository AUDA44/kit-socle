import '@/testRegistre';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@core/ui';
import { Shell, type ShellProps } from './Shell';
import { cleMenuPlie } from './menuPliable';
import { REQUETE_BUREAU } from './seuils';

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

describe('Shell : téléphone et tablette (sous le seuil de src/core/app/seuils.ts)', () => {
  let large = false;
  const ecouteurs = new Set<() => void>();
  beforeEach(() => {
    large = false;
    vi.stubGlobal('matchMedia', (requete: string) => ({
      // Écran étroit, mouvement réduit (le tiroir s'ouvre et se ferme sans animation).
      matches: requete === REQUETE_BUREAU ? large : requete.includes('reduced-motion'),
      media: requete,
      addEventListener: (_: string, f: () => void) => ecouteurs.add(f),
      removeEventListener: (_: string, f: () => void) => ecouteurs.delete(f),
      addListener: () => {},
      removeListener: () => {},
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    ecouteurs.clear();
    document.documentElement.style.overflow = '';
  });

  it('barre d’en-tête (bouton Menu de 44 px, nom) à la place du menu latéral, tiroir fermé', () => {
    rendre('accueil');
    expect(screen.queryByTestId('menu-lateral')).toBeNull();
    expect(screen.getByTestId('entete-mobile-nom').textContent).toBeTruthy();
    const bouton = screen.getByTestId('ouvrir-menu');
    expect(bouton.getAttribute('aria-label')).toBe('Menu');
    expect(bouton.getAttribute('aria-expanded')).toBe('false');
    expect(bouton.className).toContain('h-11 w-11');
    expect(screen.queryByTestId('menu-tiroir')).toBeNull();
    expect(screen.queryByTestId('nav-accueil')).toBeNull();
  });

  it('ouvre le menu complet dans une fenêtre modale liée au bouton, bloque le défilement, se ferme par Échap et rend le focus', async () => {
    rendre('admin');
    const bouton = screen.getByTestId('ouvrir-menu');
    bouton.focus();
    fireEvent.click(bouton);
    const tiroir = screen.getByTestId('menu-tiroir');
    expect(tiroir.getAttribute('role')).toBe('dialog');
    expect(tiroir.getAttribute('aria-modal')).toBe('true');
    expect(bouton.getAttribute('aria-expanded')).toBe('true');
    expect(bouton.getAttribute('aria-controls')).toBe(tiroir.id);
    // Tout le menu : sections repliables, entrée courante, profil, thème absent sans action, déconnexion.
    expect(tiroir.contains(screen.getByTestId('section-Données'))).toBe(true);
    expect(screen.getByTestId('nav-admin').getAttribute('aria-current')).toBe('page');
    expect(tiroir.contains(screen.getByTestId('deconnexion'))).toBe(true);
    expect(tiroir.contains(document.activeElement)).toBe(true);
    expect(document.documentElement.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('menu-tiroir')).toBeNull());
    expect(bouton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(bouton);
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('se ferme après le choix d’une page et par un clic sur le fond', async () => {
    rendre('accueil');
    fireEvent.click(screen.getByTestId('ouvrir-menu'));
    fireEvent.click(screen.getByTestId('nav-admin'));
    await waitFor(() => expect(screen.queryByTestId('menu-tiroir')).toBeNull());
    fireEvent.click(screen.getByTestId('ouvrir-menu'));
    fireEvent.click(screen.getByTestId('tiroir-menu-voile'));
    await waitFor(() => expect(screen.queryByTestId('menu-tiroir')).toBeNull());
  });

  it('plier une section dans le tiroir garde le tiroir ouvert ; l’action d’une fenêtre (déconnexion) le ferme d’abord', async () => {
    const deconnexion = vi.fn();
    render(
      <ToastProvider>
        <Shell route={{ nom: 'accueil' }} donnees={donnees} presentation={false} onChoisirProjet={() => {}} onDeconnexion={deconnexion}>
          {null}
        </Shell>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId('ouvrir-menu'));
    fireEvent.click(screen.getByTestId('section-Données'));
    expect(screen.getByTestId('menu-tiroir')).toBeTruthy();
    fireEvent.click(screen.getByTestId('deconnexion'));
    expect(deconnexion).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByTestId('menu-tiroir')).toBeNull());
  });

  it('écran agrandi tiroir ouvert (rotation) : menu latéral, tiroir fermé, défilement rendu', async () => {
    rendre('accueil');
    fireEvent.click(screen.getByTestId('ouvrir-menu'));
    act(() => {
      large = true;
      ecouteurs.forEach((f) => f());
    });
    expect(screen.getByTestId('menu-lateral')).toBeTruthy();
    expect(screen.queryByTestId('entete-mobile')).toBeNull();
    await waitFor(() => expect(screen.queryByTestId('menu-tiroir')).toBeNull());
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('mode présentation : ni en-tête ni tiroir', () => {
    render(
      <ToastProvider>
        <Shell route={{ nom: 'accueil' }} donnees={donnees} presentation onChoisirProjet={() => {}} onDeconnexion={() => {}}>
          {null}
        </Shell>
      </ToastProvider>,
    );
    expect(screen.queryByTestId('entete-mobile')).toBeNull();
  });
});
