// @vitest-environment node
import '@/testRegistre';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { construireApp } from '../../../../server/app';
import { ouvrirBase } from '../../../../server/base';
import { fetchVers } from '../../../../server/fetchInject';
import { creerPremierAdministrateur } from '@core/auth/session';
import { HttpAdapter } from '@core/storage/httpAdapter';
import { demarrer, initialiser, SOURCE_DISTANTE } from './acces';

const deps = { maintenant: () => '2026-10-19T08:00:00.000Z' };

function serveur() {
  const app = construireApp({ db: ouvrirBase(':memory:') });
  vi.stubGlobal('fetch', fetchVers(app));
  return app;
}

describe('démarrage (V2 · serveur)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serveur vide → assistant avec jeton d’installation → structure créée → prêt', async () => {
    serveur();
    const e = await demarrer();
    expect(e).toMatchObject({ etape: 'initialiser', nom: SOURCE_DISTANTE });
    if (e.etape !== 'initialiser') return;
    expect(e.adapter.kind).toBe('http');
    expect(e.session?.ouverte()).toBe(true);
    const pret = await initialiser(e.adapter, e.nom, { code: 'ALPHA', nom: 'Alpha' }, deps);
    expect(pret).toMatchObject({ etape: 'pret', nom: SOURCE_DISTANTE });
    expect(await e.adapter.exists('projets/ALPHA/projet.json')).toBe(true);
  });

  it('serveur installé : prêt, connexion à faire', async () => {
    serveur();
    const e = await demarrer();
    if (e.etape !== 'initialiser') throw new Error(e.etape);
    await initialiser(e.adapter, e.nom, { code: 'ALPHA', nom: 'Alpha' }, deps);
    await creerPremierAdministrateur(
      e.adapter as HttpAdapter,
      { nom: 'Marie', login: 'marie', motDePasse: 'MotDePasse1' },
      { iterations: 1000 },
    );
    e.session?.fermer();
    const suivant = await demarrer();
    expect(suivant).toMatchObject({ etape: 'pret' });
    if (suivant.etape === 'pret') expect(suivant.session?.ouverte()).toBe(false);
  });

  it('serveur injoignable → écran « Réessayer » avec un message clair', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('réseau')));
    expect(await demarrer()).toEqual({ etape: 'choisir', erreur: expect.stringMatching(/injoignable/) });
  });
});
