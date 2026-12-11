import '@/testRegistre';
import { afterEach, describe, expect, it } from 'vitest';
import { fauxSupabase } from '../../../../tests/fakes/fauxSupabase';
import { creerClientSupabase } from '@core/data/supabase/client';
import { demarrer, fabriqueSupabase, initialiser, SOURCE_DISTANTE } from './acces';

const deps = { maintenant: () => '2026-10-19T08:00:00.000Z' };

describe('démarrage (V3 · Supabase)', () => {
  afterEach(() => {
    fabriqueSupabase.client = creerClientSupabase;
  });

  it('base vide → assistant → structure créée → prêt', async () => {
    const faux = fauxSupabase();
    fabriqueSupabase.client = () => faux;
    const e = await demarrer();
    expect(e).toMatchObject({ etape: 'initialiser', nom: SOURCE_DISTANTE });
    if (e.etape !== 'initialiser') return;
    expect(e.adapter.kind).toBe('supabase');
    expect(e.session?.ouverte()).toBe(false);
    expect(await initialiser(e.adapter, e.nom, { code: 'ALPHA', nom: 'Alpha' }, deps)).toMatchObject({ etape: 'pret', session: e.session });
    expect(faux.objets('projets.json')).toHaveLength(1);
  });

  it('base installée, session reprise sur ce poste → prêt', async () => {
    const faux = fauxSupabase();
    fabriqueSupabase.client = () => faux;
    const e = await demarrer();
    if (e.etape !== 'initialiser') throw new Error(e.etape);
    await initialiser(e.adapter, e.nom, { code: 'ALPHA', nom: 'Alpha' }, deps);
    faux.connecte = 'marie@exemple.fr';
    const suivant = await demarrer();
    expect(suivant).toMatchObject({ etape: 'pret' });
    if (suivant.etape === 'pret') expect(suivant.session?.ouverte()).toBe(true);
  });

  it('configuration absente ou Supabase injoignable → écran « Réessayer » avec un message clair', async () => {
    fabriqueSupabase.client = () => creerClientSupabase('', '');
    expect(await demarrer()).toEqual({ etape: 'choisir', erreur: expect.stringMatching(/Configuration Supabase absente/) });
    const faux = fauxSupabase();
    faux.echouer('nature', 'reseau');
    fabriqueSupabase.client = () => faux;
    expect(await demarrer()).toEqual({ etape: 'choisir', erreur: expect.stringMatching(/injoignable/) });
  });
});
