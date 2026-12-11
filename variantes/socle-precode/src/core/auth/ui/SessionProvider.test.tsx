import '@/testRegistre';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ContexteStockageReact } from '@core/app/demarrage/contexte';
import { ThemeProvider } from '@core/app/ThemeProvider';
import type { Utilisateur } from '@core/domain/types';
import { serialiserJson } from '@core/storage/adapter';
import { magasinMemoire } from '@core/storage/handleStore';
import { initialiserDossier } from '@core/storage/initialisation';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import { collectionVide } from '@core/projet/domain/projet';
import { brancherDepot, definirContexte, reinitialiserApp } from '@core/store';
import { Depot } from '@core/storage/repository';
import { creerIdentite } from '@core/storage/identite';
import { hacherMotDePasse } from '../crypto';
import { MESSAGE_ECHEC_CONNEXION } from '../domain/comptes';
import { personneDeUtilisateur } from '../domain/profils';
import { cleJeton, lireComptes, type StockageJetons } from '../session';
import { ToastProvider } from '@core/ui/Toast';
import { useSession } from './contexte';
import { PorteSession } from './SessionProvider';

const H = '2026-10-19T08:00:00.000Z';
const ITERATIONS = 1000;

function Connecte() {
  const s = useSession();
  return (
    <div data-testid="application">
      {s.utilisateur.login} · {s.role} · {s.projet.code}
      <span data-testid="personne-session">{personneDeUtilisateur(s.utilisateur, s.projet.code) ?? 'aucune'}</span>
      <button onClick={s.deconnecter}>sortir</button>
    </div>
  );
}

function stockageJetons(): StockageJetons {
  const m = new Map<string, string>();
  return {
    onglet: { getItem: (c) => m.get(c) ?? null, setItem: (c, v) => void m.set(c, v), removeItem: (c) => void m.delete(c) },
    poste: magasinMemoire(),
  };
}

async function dossier(utilisateurs: Utilisateur[]): Promise<MemoryAdapter> {
  const a = new MemoryAdapter();
  await initialiserDossier(a, { code: 'DEMO-2026', nom: 'Projet de démonstration' }, H);
  if (utilisateurs.length > 0) {
    await a.writeText('_admin/users.json', serialiserJson({ ...collectionVide('users', H, 'test'), version: 1, records: utilisateurs }));
  }
  return a;
}

async function compte(login: string, mdp: string, extra: Partial<Utilisateur> = {}): Promise<Utilisateur> {
  return {
    login,
    personneId: null,
    nom: login,
    actif: true,
    ...(await hacherMotDePasse(mdp, { iterations: ITERATIONS })),
    doitChangerMotDePasse: false,
    roles: { '*': 'contributeur' },
    derniereConnexion: null,
    ...extra,
  };
}

function monter(adapter: MemoryAdapter, stockage = stockageJetons()) {
  render(
    <ThemeProvider>
      <ToastProvider>
        <ContexteStockageReact.Provider
          value={{ adapter, nom: 'Application-Test', mode: 'dossier', quitterDemo: () => undefined, changerDossier: () => undefined }}
        >
          <PorteSession stockage={stockage} iterations={ITERATIONS}>
            <Connecte />
          </PorteSession>
        </ContexteStockageReact.Provider>
      </ToastProvider>
    </ThemeProvider>,
  );
  return stockage;
}

function saisir(testId: string, valeur: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value: valeur } });
}

async function seConnecter(login: string, mdp: string) {
  saisir('champ-identifiant', login);
  saisir('champ-mot-de-passe', mdp);
  await act(async () => {
    fireEvent.click(screen.getByTestId('bouton-connexion'));
  });
  // Attendre la fin du calcul PBKDF2 : un clic pendant la vérification précédente serait ignoré (bouton occupé).
  await waitFor(() => {
    const bouton = screen.queryByTestId('bouton-connexion');
    if (bouton && (bouton as HTMLButtonElement).disabled && !screen.queryByTestId('erreur-connexion')) throw new Error('occupé');
  });
}

beforeEach(() => {
  reinitialiserApp();
  window.location.hash = '#/connexion';
});
afterEach(() => cleanup());

describe('PorteSession', () => {
  it('actualise le profil personnel depuis le dépôt sans reconnexion ni repli sur un ancien lien', async () => {
    const a = await dossier([await compte('marc.petit', 'Bonjour2026', { personneId: 'p_ancien01' })]);
    monter(a);
    await screen.findByTestId('page-connexion');
    await seConnecter('marc.petit', 'Bonjour2026');
    expect((await screen.findByTestId('personne-session')).textContent).toBe('p_ancien01');
    const depot = new Depot({ adapter: a, dossierProjet: 'projets/DEMO-2026', identite: creerIdentite('test', 'Test') });
    await depot.chargerTout();
    let debrancher = () => {};
    act(() => {
      definirContexte({ utilisateur: 'marc.petit', codeProjet: 'DEMO-2026', personneId: 'p_ancien01', aujourdhui: '2026-10-19' });
      debrancher = brancherDepot(depot);
    });
    try {
      await act(async () => {
        await depot.mutate(
          'users',
          (fichier) => ({
            ...fichier,
            records: fichier.records.map((compte) => ({
              ...compte,
              profilsProjet: {
                'DEMO-2026': { personneId: 'p_nouveau1', email: null },
              },
            })),
          }),
          { motif: 'Correction du lien annuaire' },
        );
      });
      expect(screen.getByTestId('personne-session').textContent).toBe('p_nouveau1');
      await act(async () => {
        await depot.mutate(
          'users',
          (fichier) => ({
            ...fichier,
            records: fichier.records.map((compte) => ({
              ...compte,
              profilsProjet: {
                'DEMO-2026': { personneId: null, email: null },
              },
            })),
          }),
          { motif: 'Retrait du lien annuaire' },
        );
      });
      expect(screen.getByTestId('personne-session').textContent).toBe('aucune');
    } finally {
      act(debrancher);
    }
  });

  it('premier lancement : création de l’administrateur puis application ouverte', async () => {
    const a = await dossier([]);
    monter(a);
    await screen.findByTestId('page-premier-administrateur');
    saisir('champ-admin-nom', 'Claire Dubois');
    saisir('champ-admin-identifiant', 'claire.dubois');
    saisir('champ-admin-mot-de-passe', 'Secret2026');
    saisir('champ-admin-confirmation', 'Autre2026');
    fireEvent.click(screen.getByTestId('creer-administrateur'));
    expect(await screen.findByText('Les deux mots de passe ne correspondent pas.')).toBeTruthy();
    saisir('champ-admin-confirmation', 'Secret2026');
    fireEvent.click(screen.getByTestId('creer-administrateur'));
    await screen.findByTestId('page-compte-secours');
    expect(screen.getByTestId('identifiant-compte-secours').textContent).toBe('admin.reel');
    expect(screen.getByTestId('mot-de-passe-compte-secours').textContent).toMatch(
      /^([A-HJ-NP-Z][a-km-np-z][2-9]-){2}[A-HJ-NP-Z][a-km-np-z][2-9]$/,
    );
    fireEvent.click(screen.getByTestId('continuer-apres-compte-secours'));
    expect((await screen.findByTestId('application')).textContent).toContain('claire.dubois · admin · DEMO-2026');
    const lu = await lireComptes(a);
    expect(lu.ok && lu.utilisateurs.map((u) => u.login)).toEqual(['claire.dubois', 'admin.reel']);
  }, 20_000);

  it('message neutre, puis attente de 30 s après 5 échecs ; le bon mot de passe est alors refusé', async () => {
    const a = await dossier([await compte('marc.petit', 'Bonjour2026')]);
    monter(a);
    await screen.findByTestId('page-connexion');
    await seConnecter('inconnu', 'x');
    expect((await screen.findByTestId('erreur-connexion')).textContent).toContain(MESSAGE_ECHEC_CONNEXION);
    await seConnecter('marc.petit', 'mauvais');
    expect(screen.getByTestId('erreur-connexion').textContent).toContain(MESSAGE_ECHEC_CONNEXION);
    for (let i = 0; i < 3; i++) await seConnecter('marc.petit', 'mauvais');
    expect(screen.getByTestId('erreur-connexion').textContent).toMatch(/réessayez dans \d+ s/);
    await seConnecter('marc.petit', 'Bonjour2026');
    expect(screen.queryByTestId('application')).toBeNull();
  }, 20_000);

  it('connexion, jeton conservé dans l’onglet puis déconnexion', async () => {
    const a = await dossier([await compte('marc.petit', 'Bonjour2026', { roles: { '*': 'lecteur', 'DEMO-2026': 'gestionnaire' } })]);
    const stockage = monter(a);
    await screen.findByTestId('page-connexion');
    await seConnecter('Marc.Petit', 'Bonjour2026');
    expect((await screen.findByTestId('application')).textContent).toContain('marc.petit · gestionnaire · DEMO-2026');
    cleanup();
    monter(a, stockage);
    expect((await screen.findByTestId('application')).textContent).toContain('marc.petit');
    fireEvent.click(screen.getByText('sortir'));
    expect(await screen.findByTestId('page-connexion')).toBeTruthy();
    expect(window.location.hash).toBe('#/connexion');
    cleanup();
    monter(a, stockage);
    expect(await screen.findByTestId('page-connexion')).toBeTruthy();
  }, 20_000);

  it('« Rester connecté » restaure le compte depuis le stockage du poste dans un nouvel onglet', async () => {
    const a = await dossier([await compte('marc.petit', 'Bonjour2026')]);
    const stockage = monter(a);
    await screen.findByTestId('page-connexion');
    fireEvent.click(screen.getByTestId('rester-connecte'));
    await seConnecter('marc.petit', 'Bonjour2026');
    expect(await screen.findByTestId('application')).toBeTruthy();

    cleanup();
    stockage.onglet?.removeItem(cleJeton('memoire:Application-Test'));
    monter(a, stockage);
    expect((await screen.findByTestId('application')).textContent).toContain('marc.petit');
  }, 20_000);

  it('signale l’échec de mémorisation de la reconnexion automatique', async () => {
    const a = await dossier([await compte('marc.petit', 'Bonjour2026')]);
    const stockage = stockageJetons();
    stockage.poste = {
      async lire() {
        return undefined;
      },
      async ecrire() {
        throw new Error('IndexedDB indisponible');
      },
      async supprimer() {
        throw new Error('IndexedDB indisponible');
      },
    };
    monter(a, stockage);
    await screen.findByTestId('page-connexion');
    fireEvent.click(screen.getByTestId('rester-connecte'));
    await seConnecter('marc.petit', 'Bonjour2026');
    expect((await screen.findByTestId('toast')).textContent).toContain('n’a pas pu être mémorisée dans IndexedDB');
    expect(await screen.findByTestId('application')).toBeTruthy();
  }, 20_000);

  it('mot de passe temporaire : changement obligatoire avant d’entrer', async () => {
    const a = await dossier([await compte('julie.martin', 'Provisoire1', { doitChangerMotDePasse: true })]);
    monter(a);
    await screen.findByTestId('page-connexion');
    await seConnecter('julie.martin', 'Provisoire1');
    await screen.findByTestId('page-changer-mot-de-passe');
    saisir('champ-nouveau-mot-de-passe', 'court');
    saisir('champ-confirmation-mot-de-passe', 'court');
    fireEvent.click(screen.getByTestId('valider-mot-de-passe'));
    expect(await screen.findByText('Le mot de passe doit contenir au moins 8 caractères.')).toBeTruthy();
    saisir('champ-nouveau-mot-de-passe', 'Definitif2026');
    saisir('champ-confirmation-mot-de-passe', 'Definitif2026');
    fireEvent.click(screen.getByTestId('valider-mot-de-passe'));
    expect((await screen.findByTestId('application')).textContent).toContain('julie.martin · contributeur');
    const lu = await lireComptes(a);
    expect(lu.ok && lu.utilisateurs[0]?.doitChangerMotDePasse).toBe(false);
  }, 20_000);

  it('aucun projet accessible : écran dédié', async () => {
    const a = await dossier([await compte('marc.petit', 'Bonjour2026', { roles: { AUTRE: 'admin' } })]);
    monter(a);
    await screen.findByTestId('page-connexion');
    await seConnecter('marc.petit', 'Bonjour2026');
    expect(await screen.findByTestId('page-aucun-projet')).toBeTruthy();
  }, 20_000);

  it('users.json illisible : écran de restauration, jamais d’écrasement', async () => {
    const a = await dossier([]);
    await a.writeText('_admin/users.json', '{ cassé');
    monter(a);
    expect(await screen.findByTestId('page-comptes-invalides')).toBeTruthy();
    expect((await a.readText('_admin/users.json'))?.text).toBe('{ cassé');
  });
});
