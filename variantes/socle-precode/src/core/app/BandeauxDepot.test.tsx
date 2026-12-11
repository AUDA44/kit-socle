import '@/testRegistre';
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ToastProvider } from '@core/ui';
import { ContexteStockageReact } from '@core/app/demarrage/contexte';
import { serialiserJson } from '@core/storage/adapter';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import { Instantanes } from '@core/storage/snapshots';
import { CAMILLE, depot, DOSSIER, dossierAvecVues, fichierVues, vue } from '@core/storage/testOutils';
import { BandeauxDepot, BandeauxDepotVue } from './BandeauxDepot';
import { DepotProvider, libelleSynchro, projetCourant, useDepot } from './DepotProvider';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const PROJETS = serialiserJson({
  collection: 'projets',
  schema: 1,
  version: 1,
  updatedAt: '2026-10-19T08:00:00.000Z',
  updatedBy: 'installation',
  records: [
    {
      code: 'DEMO-2026',
      nom: 'Projet de démonstration',
      dossier: DOSSIER,
      actif: true,
      options: {
        pentecoteChomee: true,
        alsaceMoselle: false,
        copieSecondaire: null,
        titre: 'Projet de démonstration',
      },
    },
  ],
});

function Synchro() {
  const etat = useDepot();
  return <span data-testid="synchro">{etat?.depot ? etat.synchro.libelle : 'chargement'}</span>;
}

function monter(adapter: MemoryAdapter, mode: 'dossier' | 'demo' = 'dossier'): void {
  const enveloppe = (enfants: ReactNode) => (
    <ContexteStockageReact.Provider
      value={{ adapter, nom: 'Application', mode, quitterDemo: () => undefined, changerDossier: () => undefined }}
    >
      <ToastProvider>
        <DepotProvider codeProjet="DEMO-2026" aujourdhui={AUJOURDHUI}>
          {enfants}
        </DepotProvider>
      </ToastProvider>
    </ContexteStockageReact.Provider>
  );
  render(
    enveloppe(
      <>
        <BandeauxDepot />
        <Synchro />
      </>,
    ),
  );
}

// Date figée : sans elle, le dépôt suit la date du jour et se recharge au passage de minuit (test instable vers 23 h 59).
const AUJOURDHUI = '2026-10-19';
describe('libellé de synchronisation', () => {
  it('états du menu', () => {
    expect(libelleSynchro('dossier', 1_000, null, null, 9_000)).toEqual({ etat: 'ok', libelle: 'Dossier partagé · synchro il y a 8 s' });
    expect(libelleSynchro('dossier', null, null, null, 0).libelle).toBe('Dossier partagé · synchronisé');
    expect(libelleSynchro('dossier', 1_000, 'x', null, 0).etat).toBe('erreur');
    expect(libelleSynchro('demo', null, null, null, 0)).toEqual({ etat: 'demo', libelle: 'Démonstration · données en mémoire' });
    expect(libelleSynchro('dossier', 0, null, { fichier: 'vues.json', verrou: null }, 0)).toEqual({
      etat: 'attente',
      libelle: 'En attente du verrou de vues.json…',
    });
  });

  it('projet courant lu dans projets.json, repli sur projets/<code>', async () => {
    const adapter = new MemoryAdapter({ fichiers: { 'projets.json': PROJETS } });
    expect(await projetCourant(adapter, 'AUTRE')).toMatchObject({ code: 'DEMO-2026', dossier: DOSSIER });
    expect(await projetCourant(new MemoryAdapter(), 'XX-1')).toEqual({ code: 'XX-1', dossier: 'projets/XX-1' });
  });
});

describe('bandeaux (présentation)', () => {
  const base = {
    attente: null,
    verrou: null,
    invalides: [],
    changements: null,
    peutForcer: true,
    onForcer: () => Promise.resolve(),
    onRestaurer: () => Promise.resolve(),
    onFermerVerrou: () => undefined,
    onFermerChangements: () => undefined,
  };

  it('rien à afficher', () => {
    const { container } = render(<BandeauxDepotVue {...base} />);
    expect(container.innerHTML).toBe('');
  });

  it('verrou occupé : message et Forcer (masqué sans droit)', () => {
    const onForcer = vi.fn(() => Promise.resolve());
    const verrou = {
      cle: 'vues' as const,
      fichier: 'vues.json',
      message: 'vues.json est verrouillé par Hugo M. (PC-0423) depuis 4 min. Réessayez dans quelques secondes.',
    };
    const { rerender } = render(<BandeauxDepotVue {...base} verrou={verrou} onForcer={onForcer} />);
    expect(screen.getByTestId('bandeau-verrou').textContent).toContain('verrouillé par Hugo M. (PC-0423) depuis 4 min');
    fireEvent.click(screen.getByTestId('forcer-deverrouillage'));
    expect(onForcer).toHaveBeenCalledWith('vues');
    rerender(<BandeauxDepotVue {...base} verrou={verrou} peutForcer={false} />);
    expect(screen.queryByTestId('forcer-deverrouillage')).toBeNull();
  });

  it('attente du verrou et changements reçus', () => {
    const onFermer = vi.fn();
    render(
      <BandeauxDepotVue
        {...base}
        attente={{
          fichier: 'vues.json',
          verrou: { user: 'h.martin', nom: 'Hugo M.', poste: 'PC-0423', session: 's', since: '', expiresAt: '' },
        }}
        changements={{ cles: ['vues'], total: 3, auteurs: [], texte: '3 changements par Hugo M.' }}
        onFermerChangements={onFermer}
      />,
    );
    expect(screen.getByTestId('bandeau-attente-verrou').textContent).toContain('Hugo M. (PC-0423)');
    expect(screen.getByTestId('bandeau-changements').textContent).toContain('3 changements par Hugo M.');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le bandeau' }));
    expect(onFermer).toHaveBeenCalled();
  });

  it('propose les instantanés sans copie locale, mais pas sans droit ni pour les comptes globaux', () => {
    const invalide = { cle: 'vues' as const, fichier: 'vues.json', erreur: new Error('JSON invalide'), copie: null };
    const onInstantane = vi.fn(() => Promise.resolve());
    const { rerender } = render(<BandeauxDepotVue {...base} invalides={[invalide]} onInstantane={onInstantane} />);
    fireEvent.click(screen.getByTestId('restaurer-instantane-vues'));
    expect(onInstantane).toHaveBeenCalledWith('vues');
    rerender(<BandeauxDepotVue {...base} invalides={[invalide]} onInstantane={onInstantane} peutRestaurer={false} />);
    expect(screen.queryByTestId('restaurer-instantane-vues')).toBeNull();
    rerender(<BandeauxDepotVue {...base} invalides={[{ ...invalide, cle: 'users' }]} onInstantane={onInstantane} />);
    expect(screen.queryByTestId('restaurer-instantane-users')).toBeNull();
  });
});

describe('bandeaux branchés sur le dépôt', () => {
  it('compare puis restaure un instantané depuis le bandeau sans copie locale, avec sauvegarde de sécurité', async () => {
    const adapter = dossierAvecVues();
    await adapter.writeText('projets.json', PROJETS);
    const d = depot(adapter, CAMILLE);
    const sauvegarde = await new Instantanes(d).creer('manuel');
    const corrompu = '{"collection": "vues", oups}';
    await adapter.writeText(`${DOSSIER}/vues.json`, corrompu);
    monter(adapter);
    fireEvent.click(await screen.findByTestId('restaurer-instantane-vues'));
    const choix = await screen.findByTestId('choix-instantane-bandeau');
    await waitFor(() => expect(choix.querySelector(`option[value="${sauvegarde.nom}"]`)).not.toBeNull());
    fireEvent.change(choix, { target: { value: sauvegarde.nom } });
    expect(screen.getByTestId('confirmer-instantane-bandeau').hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /^Annuler$/ }));
    expect((await adapter.readText(`${DOSSIER}/vues.json`))?.text).toBe(corrompu);
    fireEvent.click(screen.getByTestId('restaurer-instantane-vues'));
    await waitFor(() => expect(screen.getByTestId('comparer-instantane-bandeau').hasAttribute('disabled')).toBe(false));
    fireEvent.change(screen.getByTestId('choix-instantane-bandeau'), { target: { value: sauvegarde.nom } });
    fireEvent.click(screen.getByTestId('comparer-instantane-bandeau'));
    expect((await screen.findByTestId('comparaison-instantane-bandeau')).textContent).toContain(
      'comparaison objet par objet est impossible',
    );
    fireEvent.click(screen.getByTestId('confirmer-instantane-bandeau'));
    await waitFor(() => expect(screen.queryByTestId('bandeau-fichier-invalide')).toBeNull());
    const donnees = await d.load('vues', { recharger: true });
    expect(donnees.records.length).toBeGreaterThan(0);
    const instantanes = new Instantanes(d);
    const securite = (await instantanes.lister()).find((i) => i.motif === 'avant-restauration');
    expect(securite).toBeDefined();
    expect((await instantanes.ouvrir(securite!.nom)).textes.get('vues.json')).toBe(corrompu);
  });

  it('fichier corrompu au démarrage : bandeau, puis restauration de la dernière copie', async () => {
    const adapter = dossierAvecVues();
    await adapter.writeText('projets.json', PROJETS);
    await depot(adapter, CAMILLE).mutate('vues', (f) => ({ ...f, records: [...f.records, vue('vue_00000002')] }));
    await adapter.writeText(`${DOSSIER}/vues.json`, '{\n  "collection": "vues",\n  oups\n}');
    monter(adapter);

    const bandeau = await screen.findByTestId('bandeau-fichier-invalide');
    expect(bandeau.textContent).toContain('vues.json est illisible (ligne 3)');
    const bouton = await screen.findByTestId('restaurer-copie');
    expect(bouton.textContent).toContain('Restaurer la dernière copie');
    fireEvent.click(bouton);
    await waitFor(() => expect(screen.queryByTestId('bandeau-fichier-invalide')).toBeNull());
    const restaure = JSON.parse((await adapter.readText(`${DOSSIER}/vues.json`))?.text ?? '') as { version: number };
    expect(restaure.version).toBe(2);
    expect(await screen.findByText(/restaurée/)).toBeTruthy();
  });

  it('changements d’un autre poste : bandeau « 1 changement par Camille R. » après 15 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const adapter = new MemoryAdapter({
      fichiers: {
        'projets.json': PROJETS,
        [`${DOSSIER}/vues.json`]: fichierVues([vue('vue_00000001')]),
        '_admin/users.json': serialiserJson({
          collection: 'users',
          schema: 1,
          version: 1,
          updatedAt: '2026-10-19T08:00:00.000Z',
          updatedBy: 'installation',
          records: [
            {
              login: 'c.roy',
              personneId: null,
              nom: 'Camille Roy',
              actif: true,
              hash: 'aGFzaA==',
              sel: 'c2Vs',
              iterations: 600000,
              doitChangerMotDePasse: false,
              roles: { 'DEMO-2026': 'contributeur' },
              derniereConnexion: null,
            },
          ],
        }),
      },
    });
    monter(adapter);
    await waitFor(() => expect(screen.getByTestId('synchro').textContent).toMatch(/^Dossier partagé/));
    await depot(adapter, CAMILLE).mutate('vues', (f) => ({ ...f, records: [...f.records, vue('vue_cami0001')] }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    const bandeau = await screen.findByTestId('bandeau-changements');
    expect(bandeau.textContent).toContain('1 changement par Camille R.');
  });

  it('verrou occupé lors d’une écriture : bandeau puis Forcer le déverrouillage', async () => {
    const adapter = dossierAvecVues();
    await adapter.writeText('projets.json', PROJETS);
    await adapter.writeText(
      `${DOSSIER}/_locks/vues.lock`,
      serialiserJson({
        user: 'h.martin',
        nom: 'Hugo M.',
        poste: 'PC-0423',
        session: 's_hugo',
        since: new Date(Date.now() - 4 * 60_000).toISOString(),
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      }),
    );
    let ecrire: (() => Promise<unknown>) | null = null;
    const surEcriture = (fonction: (() => Promise<unknown>) | null) => {
      ecrire = fonction;
    };
    function Declencheur({ publier }: { publier: typeof surEcriture }) {
      const etat = useDepot();
      const d = etat?.depot;
      useEffect(() => {
        publier(d ? () => d.mutate('vues', (f) => ({ ...f, records: [...f.records, vue('vue_00000009')] })).catch(() => null) : null);
      }, [d, publier]);
      return null;
    }
    render(
      <ContexteStockageReact.Provider
        value={{ adapter, nom: 'Application', mode: 'dossier', quitterDemo: () => undefined, changerDossier: () => undefined }}
      >
        <ToastProvider>
          <DepotProvider codeProjet="DEMO-2026" aujourdhui={AUJOURDHUI}>
            <BandeauxDepot />
            <Declencheur publier={surEcriture} />
          </DepotProvider>
        </ToastProvider>
      </ContexteStockageReact.Provider>,
    );
    await waitFor(() => expect(ecrire).not.toBeNull());
    await act(async () => {
      await (ecrire as unknown as () => Promise<unknown>)();
    });
    const bandeau = await screen.findByTestId('bandeau-verrou', {}, { timeout: 8_000 });
    expect(bandeau.textContent).toContain('vues.json est verrouillé par Hugo M. (PC-0423) depuis 4 min');
    fireEvent.click(screen.getByTestId('forcer-deverrouillage'));
    await waitFor(() => expect(screen.queryByTestId('bandeau-verrou')).toBeNull());
    expect(await adapter.exists(`${DOSSIER}/_locks/vues.lock`)).toBe(false);
    expect(await screen.findByText(/tracé au journal/)).toBeTruthy();
  }, 15_000);
});
