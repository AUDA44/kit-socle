// @vitest-environment jsdom
import '@/testRegistre';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { cheminDe, formatHash, lien, modifierQuery, navigate, parseHash, resoudreRoute, useRoute, type Route } from './router';

const route = (hash: string) => resoudreRoute(parseHash(hash));

describe('parseHash', () => {
  it('découpe chemin, segments et paramètres', () => {
    expect(parseHash('#/tickets?vue=kanban&nature=anomalie')).toEqual({
      chemin: '/tickets',
      segments: ['tickets'],
      query: { vue: 'kanban', nature: 'anomalie' },
    });
  });

  it('normalise les barres obliques et accepte une chaîne sans #', () => {
    expect(parseHash('//planning//gantt/').chemin).toBe('/planning/gantt');
    expect(parseHash('').chemin).toBe('/');
    expect(parseHash('#').segments).toEqual([]);
  });

  it('décode les segments et les valeurs', () => {
    const e = parseHash('#/tickets/ANO%20031?q=r%C3%A9f%C3%A9rence+%C3%A9t%C3%A9');
    expect(e.segments).toEqual(['tickets', 'ANO 031']);
    expect(e.query).toEqual({ q: 'référence été' });
  });

  it('tolère un encodage invalide', () => {
    expect(parseHash('#/tickets/%E0%A4%A').segments).toEqual(['tickets', '%E0%A4%A']);
  });
});

describe('formatHash', () => {
  it('construit le hash avec les paramètres non vides', () => {
    expect(formatHash('/tickets', { vue: 'kanban', vide: '', absent: undefined })).toBe('#/tickets?vue=kanban');
    expect(formatHash('tableau-de-bord')).toBe('#/tableau-de-bord');
  });

  it('est l’inverse de parseHash', () => {
    const h = formatHash('/recette/campagnes/REC-02', { today: '2026-10-19', q: 'a b&c' });
    const e = parseHash(h);
    expect(e.chemin).toBe('/recette/campagnes/REC-02');
    expect(e.query).toEqual({ today: '2026-10-19', q: 'a b&c' });
  });
});

describe('resoudreRoute', () => {
  it.each<[string, Route]>([
    ['', { nom: 'accueil' }],
    ['#/', { nom: 'accueil' }],
    ['#/accueil', { nom: 'accueil' }],
    ['#/admin', { nom: 'admin', onglet: 'utilisateurs' }],
    ['#/admin/projets', { nom: 'admin', onglet: 'projets' }],
    ['#/connexion', { nom: 'connexion' }],
    ['#/demo?today=2026-10-19', { nom: 'demo' }],
  ])('%s', (hash, attendu) => {
    expect(route(hash)).toEqual(attendu);
  });

  it.each(['#/inconnu', '#/admin/secret', '#/accueil/x', '#/demo/2'])('%s → introuvable', (hash) => {
    expect(route(hash).nom).toBe('introuvable');
  });

  it('cheminDe est l’inverse de resoudreRoute', () => {
    const routes: Route[] = [{ nom: 'accueil' }, { nom: 'admin', onglet: 'donnees' }, { nom: 'connexion' }];
    for (const r of routes) expect(route(cheminDe(r))).toEqual(r);
    expect(lien({ nom: 'admin', onglet: 'annuaire' }, { personne: 'p_1' })).toBe('#/admin/annuaire?personne=p_1');
  });
});

describe('navigate et useRoute', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '#/');
  });

  it('suit les changements de hash', async () => {
    const { result } = renderHook(() => useRoute());
    await act(async () => {
      navigate('/admin/projets', { onglet: 'historique' });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(window.location.hash).toBe('#/admin/projets?onglet=historique');
    expect(result.current.route).toEqual({ nom: 'admin', onglet: 'projets' });
    expect(result.current.emplacement.query).toEqual({ onglet: 'historique' });
  });

  it('remplace l’entrée et met à jour les paramètres', () => {
    const { result } = renderHook(() => useRoute());
    act(() => navigate({ nom: 'accueil' }, { vue: 'liste' }, { remplacer: true }));
    expect(result.current.emplacement.query).toEqual({ vue: 'liste' });
    act(() => modifierQuery({ vue: 'kanban', nature: 'demande' }));
    expect(window.location.hash).toBe('#/accueil?vue=kanban&nature=demande');
    act(() => modifierQuery({ nature: '' }));
    expect(result.current.emplacement.query).toEqual({ vue: 'kanban' });
  });
});
