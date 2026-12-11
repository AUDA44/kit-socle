import '@/testRegistre';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { CLE_THEME } from './ThemeProvider';
import { CLE_MODE_DEMO } from '@/demo/amorcage';
import { depotActif } from '@core/store';
import { SOURCE_DISTANTE } from './demarrage/acces';

/** Écran de démarrage sous jsdom : pas de sélecteur de dossier (V1), pas de serveur joignable (V2, V3). */
const ECRAN_DEMARRAGE = SOURCE_DISTANTE ? 'ecran-choisir-dossier' : 'ecran-incompatible';

async function rendreApp(testId = 'menu-lateral') {
  render(<App />);
  await screen.findByTestId(testId);
}

function allerA(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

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

describe('App (coquille)', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: stockageMemoire(), configurable: true });
    // La coquille s'ouvre ici sur le stockage de démonstration (pas de dossier partagé sous jsdom).
    const session = stockageMemoire();
    session.setItem(CLE_MODE_DEMO, '1');
    Object.defineProperty(window, 'sessionStorage', { value: session, configurable: true });
    window.location.hash = '#/accueil?today=2026-10-19';
  });
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-presentation');
  });

  it('affiche le menu, le fil et la page d’accueil', async () => {
    await rendreApp();
    expect(screen.getByTestId('page-title').textContent).toBe('Accueil');
    expect(screen.getByTestId('page-fil').textContent).toBe('DEMO-2026 · lundi 19 octobre');
    expect(screen.getByTestId('nav-accueil').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('accueil-modules').textContent).toContain('Administration');
  });

  it('change d’écran quand le hash change', async () => {
    await rendreApp();
    allerA('#/admin/utilisateurs');
    expect(await screen.findByTestId('page-admin')).toBeTruthy();
    expect(screen.getByTestId('nav-admin').getAttribute('aria-current')).toBe('page');
    allerA('#/nulle-part');
    expect(screen.getByTestId('page-introuvable')).toBeTruthy();
  });

  it('recherche globale : exclut les identifiants en double et le signale sans rien supprimer', async () => {
    await rendreApp();
    // Le dépôt est branché juste après le premier rendu : on l'attend (machine chargée).
    const depot = await waitFor(() => depotActif());
    const avant = await depot.load('personnes');
    const modele = avant.records[0];
    if (!modele) throw new Error('La personne de démonstration est absente.');
    await act(async () => {
      await depot.mutate('personnes', (fichier) => ({
        ...fichier,
        records: [...fichier.records, { ...modele, id: 'p_doublon1', nom: 'Premier' }, { ...modele, id: 'p_doublon1', nom: 'Second' }],
      }));
    });
    expect(screen.getByTestId('menu-lateral')).toBeTruthy();
    expect((await screen.findByTestId('toast')).textContent).toContain('personne:p_doublon1');
    expect((await depot.load('personnes')).records.filter((p) => p.id === 'p_doublon1')).toHaveLength(2);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const champ = await screen.findByTestId('champ-palette-commandes');
    expect(screen.getByTestId('doublons-recherche').textContent).toContain('personne:p_doublon1');
    fireEvent.change(champ, { target: { value: modele.nom } });
    await screen.findByTestId(`resultat-palette-personne:${modele.id}`);
    fireEvent.change(champ, { target: { value: 'Administration' } });
    await screen.findByTestId('resultat-palette-page:admin');
    expect(screen.queryByTestId('resultat-palette-personne:p_doublon1')).toBeNull();
  });

  it('bascule et mémorise le mode clair / sombre', async () => {
    await rendreApp();
    expect(document.documentElement.dataset.mode).toBe('clair');
    fireEvent.click(screen.getByTestId('bascule-theme'));
    expect(document.documentElement.dataset.mode).toBe('sombre');
    expect(window.localStorage.getItem(CLE_THEME)).toBe('sombre');
  });

  it('gère le raccourci P (présentation)', async () => {
    await rendreApp();
    act(() => {
      fireEvent.keyDown(window, { key: 'p' });
    });
    expect(document.documentElement.hasAttribute('data-presentation')).toBe(true);
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(document.documentElement.hasAttribute('data-presentation')).toBe(false);
  });

  it('démonstration : connecté en Admin Démo ; la déconnexion affiche la connexion hors de la coquille', async () => {
    await rendreApp();
    expect(screen.getByTestId('menu-lateral').textContent).toContain('Admin Démo');
    expect(screen.getByTestId('menu-lateral').textContent).toContain('Administrateur');
    fireEvent.click(screen.getByTestId('deconnexion'));
    await screen.findByTestId('page-connexion');
    expect(screen.queryByTestId('menu-lateral')).toBeNull();
    expect(window.location.hash).toBe('#/connexion');
    expect(screen.getByTestId('comptes-demo').textContent).toContain('lecteur.demo');
    fireEvent.click(screen.getByTestId('reconnecter-admin-demo'));
    await screen.findByTestId('menu-lateral');
    expect(window.location.hash).toBe('#/accueil');
  });

  it('lecteur : menu restreint et écran d’administration refusé', async () => {
    await rendreApp();
    fireEvent.click(screen.getByTestId('deconnexion'));
    await screen.findByTestId('page-connexion');
    fireEvent.change(screen.getByTestId('champ-identifiant'), { target: { value: 'lecteur.demo' } });
    fireEvent.change(screen.getByTestId('champ-mot-de-passe'), { target: { value: 'demo2026' } });
    fireEvent.click(screen.getByTestId('bouton-connexion'));
    await screen.findByTestId('menu-lateral', {}, { timeout: 10_000 });
    expect(screen.getByTestId('menu-lateral').textContent).toContain('Lecteur');
    expect(screen.queryByTestId('nav-admin')).toBeNull();
    expect(screen.getByTestId('changer-mot-de-passe')).toBeTruthy();
    allerA('#/admin');
    expect(screen.getByTestId('page-acces-refuse')).toBeTruthy();
  }, 20_000);

  it('sans dossier ni démonstration : écran de démarrage', async () => {
    window.sessionStorage.removeItem(CLE_MODE_DEMO);
    await rendreApp(ECRAN_DEMARRAGE);
    expect(screen.queryByTestId('menu-lateral')).toBeNull();
  });

  it('quitter la démonstration ramène au démarrage', async () => {
    window.location.hash = '#/demo';
    await rendreApp('page-demo');
    fireEvent.click(screen.getByTestId('quitter-demo'));
    await screen.findByTestId(ECRAN_DEMARRAGE);
    expect(window.sessionStorage.getItem(CLE_MODE_DEMO)).toBeNull();
  });
});
