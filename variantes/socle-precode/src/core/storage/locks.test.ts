import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serialiserJson } from './adapter';
import { VerrouOccupeError } from './errors';
import { Journal } from './journal';
import { cheminVerrou, GestionnaireVerrous, type CibleVerrou, type InfoAttenteVerrou } from './locks';
import { MemoryAdapter } from './memoryAdapter';
import { CAMILLE, DOSSIER, HUGO, lireJson, T0 } from './testOutils';

const CIBLE: CibleVerrou = { dossier: DOSSIER, nom: 'tickets', fichier: 'tickets.json' };
const CHEMIN = `${DOSSIER}/_locks/tickets.lock`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Promesse résolue ou rejetée, sans rejet non géré pendant l'avancée des minuteries. */
function suivre<T>(p: Promise<T>): { etat: () => 'attente' | 'ok' | 'erreur'; valeur: () => T; erreur: () => unknown } {
  let etat: 'attente' | 'ok' | 'erreur' = 'attente';
  let valeur: T | undefined;
  let erreur: unknown;
  p.then(
    (v) => {
      etat = 'ok';
      valeur = v;
    },
    (e: unknown) => {
      etat = 'erreur';
      erreur = e;
    },
  );
  return { etat: () => etat, valeur: () => valeur as T, erreur: () => erreur };
}

describe('verrous', () => {
  it('chemin du verrou dans _locks du dossier technique', () => {
    expect(cheminVerrou(CIBLE)).toBe(CHEMIN);
    expect(cheminVerrou({ dossier: '', nom: 'projets', fichier: 'projets.json' })).toBe('_locks/projets.lock');
  });

  it('prend le verrou avec user, poste, session, since, expiresAt puis le libère', async () => {
    const adapter = new MemoryAdapter();
    const g = new GestionnaireVerrous(adapter, HUGO);
    const resultat = await g.withLock(CIBLE, async () => {
      const contenu = await lireJson(adapter, CHEMIN);
      expect(contenu).toMatchObject({
        user: 'h.martin',
        nom: 'Hugo M.',
        poste: 'PC-0423',
        session: 's_hugo0001',
        since: '2026-10-20T08:00:00.000Z',
        expiresAt: '2026-10-20T08:00:30.000Z',
      });
      return 42;
    });
    expect(resultat).toBe(42);
    expect(await adapter.exists(CHEMIN)).toBe(false);
  });

  it('libère le verrou même si le traitement échoue', async () => {
    const adapter = new MemoryAdapter();
    const g = new GestionnaireVerrous(adapter, HUGO);
    await expect(g.withLock(CIBLE, () => Promise.reject(new Error('boum')))).rejects.toThrow('boum');
    expect(await adapter.exists(CHEMIN)).toBe(false);
  });

  it('verrou détenu par un autre : attente active jusqu’à 5 s puis message explicite', async () => {
    const adapter = new MemoryAdapter();
    const hugo = new GestionnaireVerrous(adapter, HUGO);
    const attentes: InfoAttenteVerrou[] = [];
    const camille = new GestionnaireVerrous(adapter, CAMILLE, { onAttente: (i) => attentes.push(i) });
    await hugo.acquerir(CIBLE);
    vi.setSystemTime(T0 + 4 * 60_000);
    // Le verrou de Hugo est renouvelé (il écrit encore) : on simule un renouvellement récent.
    const contenu = (await lireJson(adapter, CHEMIN)) as Record<string, string>;
    await adapter.writeText(CHEMIN, serialiserJson({ ...contenu, expiresAt: new Date(T0 + 4 * 60_000 + 30_000).toISOString() }));

    const prise = suivre(camille.acquerir(CIBLE));
    await vi.advanceTimersByTimeAsync(4_900);
    expect(prise.etat()).toBe('attente');
    expect(attentes.length).toBeGreaterThan(5);
    expect(attentes[0]?.verrou?.user).toBe('h.martin');
    await vi.advanceTimersByTimeAsync(400);
    expect(prise.etat()).toBe('erreur');
    const e = prise.erreur();
    expect(e).toBeInstanceOf(VerrouOccupeError);
    expect((e as Error).message).toBe('tickets.json est verrouillé par Hugo M. (PC-0423) depuis 4 min. Réessayez dans quelques secondes.');
  });

  it('attend puis obtient le verrou dès qu’il est libéré', async () => {
    const adapter = new MemoryAdapter();
    const hugo = new GestionnaireVerrous(adapter, HUGO);
    const camille = new GestionnaireVerrous(adapter, CAMILLE);
    const detenu = await hugo.acquerir(CIBLE);
    const prise = suivre(camille.acquerir(CIBLE));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(prise.etat()).toBe('attente');
    await hugo.liberer(detenu);
    await vi.advanceTimersByTimeAsync(300);
    expect(prise.etat()).toBe('ok');
    expect(await lireJson(adapter, CHEMIN)).toMatchObject({ user: 'c.roy' });
  });

  it('un verrou expiré (poste planté) est repris', async () => {
    const adapter = new MemoryAdapter();
    await adapter.writeText(
      CHEMIN,
      serialiserJson({
        user: 'h.martin',
        poste: 'PC-0423',
        session: 's_ancienne',
        since: '2026-10-20T07:00:00.000Z',
        expiresAt: '2026-10-20T07:00:30.000Z',
      }),
    );
    const camille = new GestionnaireVerrous(adapter, CAMILLE);
    const detenu = await camille.acquerir(CIBLE);
    expect(detenu.contenu.user).toBe('c.roy');
    expect(await lireJson(adapter, CHEMIN)).toMatchObject({ session: 's_cami0001' });
  });

  it('un .lock illisible est attendu tant qu’il est récent, puis repris au bout de 30 s', async () => {
    const adapter = new MemoryAdapter();
    await adapter.writeText(CHEMIN, '{ pas du json');
    const camille = new GestionnaireVerrous(adapter, CAMILLE, { attenteMaxMs: 60_000 });
    const prise = suivre(camille.acquerir(CIBLE));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(prise.etat()).toBe('attente');
    await vi.advanceTimersByTimeAsync(11_000);
    expect(prise.etat()).toBe('ok');
  });

  it('le verrou est renouvelé toutes les 10 s pendant une écriture longue', async () => {
    const adapter = new MemoryAdapter();
    const hugo = new GestionnaireVerrous(adapter, HUGO);
    const camille = new GestionnaireVerrous(adapter, CAMILLE);
    let fin: () => void = () => undefined;
    const travail = suivre(hugo.withLock(CIBLE, () => new Promise<void>((r) => (fin = r))));
    await vi.advanceTimersByTimeAsync(45_000);
    const contenu = (await lireJson(adapter, CHEMIN)) as { since: string; expiresAt: string };
    expect(contenu.since).toBe('2026-10-20T08:00:00.000Z');
    expect(Date.parse(contenu.expiresAt)).toBeGreaterThan(T0 + 45_000);
    const prise = suivre(camille.acquerir(CIBLE));
    await vi.advanceTimersByTimeAsync(5_500);
    expect(prise.etat()).toBe('erreur');
    fin();
    await vi.advanceTimersByTimeAsync(0);
    expect(travail.etat()).toBe('ok');
    expect(await adapter.exists(CHEMIN)).toBe(false);
  });

  it('forcer le déverrouillage supprime le verrou et le trace au journal (action unlock)', async () => {
    const adapter = new MemoryAdapter();
    const hugo = new GestionnaireVerrous(adapter, HUGO);
    const camille = new GestionnaireVerrous(adapter, CAMILLE);
    const detenu = await hugo.acquerir(CIBLE);
    const journal = new Journal(adapter, DOSSIER, (fn) => camille.withLock({ dossier: DOSSIER, nom: 'journal', fichier: 'journal' }, fn));
    const supprime = await camille.forceUnlock(CIBLE, journal, 'Poste de Hugo bloqué');
    expect(supprime?.user).toBe('h.martin');
    expect(await adapter.exists(CHEMIN)).toBe(false);
    const { lignes } = await journal.lire();
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      user: 'c.roy',
      collection: 'tickets',
      id: 'tickets.json',
      action: 'unlock',
      avant: { user: 'h.martin', poste: 'PC-0423' },
      apres: null,
      motif: 'Poste de Hugo bloqué',
    });
    // Camille reprend le verrou ; Hugo constate au renouvellement qu'il l'a perdu et ne supprime pas celui de Camille.
    await camille.acquerir(CIBLE);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(detenu.perdu()).toBe(true);
    await hugo.liberer(detenu);
    expect(await lireJson(adapter, CHEMIN)).toMatchObject({ user: 'c.roy' });
  });

  it('forcer sans verrou ne journalise rien', async () => {
    const adapter = new MemoryAdapter();
    const g = new GestionnaireVerrous(adapter, HUGO);
    const journal = new Journal(adapter, DOSSIER, (fn) => fn());
    expect(await g.forceUnlock(CIBLE, journal)).toBeNull();
    expect((await journal.lire()).lignes).toHaveLength(0);
  });

  it('liste les verrous actifs avec leur état d’expiration', async () => {
    const adapter = new MemoryAdapter();
    const g = new GestionnaireVerrous(adapter, HUGO);
    await g.acquerir(CIBLE);
    await adapter.writeText(
      `${DOSSIER}/_locks/vues.lock`,
      serialiserJson({
        user: 'c.roy',
        poste: 'PC-0101',
        session: 's',
        since: '2026-10-20T07:00:00.000Z',
        expiresAt: '2026-10-20T07:00:30.000Z',
      }),
    );
    const verrous = await g.lister(DOSSIER);
    expect(verrous.map((v) => [v.nom, v.expire])).toEqual([
      ['tickets', false],
      ['vues', true],
    ]);
  });
});
