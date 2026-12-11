import { describe, expect, it } from 'vitest';
import {
  ajouterMois,
  debutMois,
  deplacerFocus,
  evenementsParJour,
  finEvenement,
  finMois,
  grilleMois,
  joursDeGrille,
  libelleAutres,
  libelleEvenementAccessible,
  libelleJour,
  libelleMois,
  limiterEvenements,
} from './logiqueCalendrier';

describe('grilleMois', () => {
  it('novembre 2026 : 6 semaines du lundi au dimanche, jours débordants et numéros ISO', () => {
    // Le 1er novembre 2026 est un dimanche et le 30 un lundi : la grille va du 26 octobre au 6 décembre.
    const g = grilleMois('2026-11-15');
    expect(g).toHaveLength(6);
    expect(g.map((s) => s.numero)).toEqual([44, 45, 46, 47, 48, 49]);
    expect(g[0]?.lundi).toBe('2026-10-26');
    expect(g[0]?.jours[0]).toMatchObject({ date: '2026-10-26', jour: 26, dansMois: false, weekend: false, ouvre: true });
    expect(g[0]?.jours[6]).toMatchObject({ date: '2026-11-01', dansMois: true, weekend: true, ferie: true, ouvre: false });
    expect(g[5]?.jours[0]).toMatchObject({ date: '2026-11-30', dansMois: true });
    expect(g[5]?.jours[1]).toMatchObject({ date: '2026-12-01', jour: 1, dansMois: false });
    expect(g.every((s) => s.jours.length === 7)).toBe(true);
    expect(joursDeGrille(g)).toHaveLength(42);
  });

  it('octobre 2026 : 5 semaines, le dernier jour du mois est dans la grille', () => {
    const g = grilleMois('2026-10-10');
    expect(g).toHaveLength(5);
    expect(joursDeGrille(g)).toContain('2026-10-31');
    expect(g[4]?.jours[6]?.date).toBe('2026-11-01');
  });

  it('février 2027 commençant un lundi : 4 semaines sans jour débordant', () => {
    const g = grilleMois('2027-02-10');
    expect(g).toHaveLength(4);
    expect(joursDeGrille(g).every((d) => d.startsWith('2027-02'))).toBe(true);
    expect(g.every((s) => s.jours.length === 7)).toBe(true);
  });

  it('marque week-ends et jours fériés comme non ouvrés (14 juillet 2026, mardi)', () => {
    const jours = grilleMois('2026-07-01').flatMap((s) => s.jours);
    expect(jours.find((j) => j.date === '2026-07-14')).toMatchObject({ ferie: true, ouvre: false, weekend: false });
    expect(jours.find((j) => j.date === '2026-07-13')).toMatchObject({ ferie: false, ouvre: true });
    expect(jours.find((j) => j.date === '2026-07-11')).toMatchObject({ weekend: true, ouvre: false });
  });

  it('la semaine 1 de janvier 2026 démarre le lundi 29 décembre 2025 (numéro ISO 1)', () => {
    const g = grilleMois('2026-01-15');
    expect(g[0]?.lundi).toBe('2025-12-29');
    expect(g[0]?.numero).toBe(1);
    expect(g[0]?.jours[0]?.dansMois).toBe(false);
  });

  it('respecte les options du calendrier (Pentecôte travaillée)', () => {
    const chome = grilleMois('2026-05-01')
      .flatMap((s) => s.jours)
      .find((j) => j.date === '2026-05-25');
    const travaille = grilleMois('2026-05-01', { pentecoteChomee: false })
      .flatMap((s) => s.jours)
      .find((j) => j.date === '2026-05-25');
    expect(chome?.ferie).toBe(true);
    expect(travaille?.ferie).toBe(false);
  });
});

describe('navigation de dates', () => {
  it('début/fin de mois', () => {
    expect(debutMois('2026-11-21')).toBe('2026-11-01');
    expect(finMois('2026-11-21')).toBe('2026-11-30');
    expect(finMois('2028-02-10')).toBe('2028-02-29');
  });

  it('ajouterMois ramène le quantième au dernier jour et franchit les années', () => {
    expect(ajouterMois('2027-01-31', 1)).toBe('2027-02-28');
    expect(ajouterMois('2026-12-15', 1)).toBe('2027-01-15');
    expect(ajouterMois('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('ajouterMois refuse de sortir de 2000-2099', () => {
    expect(ajouterMois('2099-12-10', 1)).toBe('2099-12-10');
    expect(ajouterMois('2000-01-10', -1)).toBe('2000-01-10');
  });

  it('libellés français', () => {
    expect(libelleMois('2026-11-21')).toBe('novembre 2026');
    expect(libelleJour('2026-11-21')).toBe('samedi 21 novembre 2026');
    expect(libelleJour('2026-11-01')).toBe('dimanche 1er novembre 2026');
  });

  it('deplacerFocus : flèches, début/fin de semaine, pages', () => {
    expect(deplacerFocus('2026-11-18', 'ArrowLeft')).toBe('2026-11-17');
    expect(deplacerFocus('2026-11-18', 'ArrowRight')).toBe('2026-11-19');
    expect(deplacerFocus('2026-11-18', 'ArrowUp')).toBe('2026-11-11');
    expect(deplacerFocus('2026-11-18', 'ArrowDown')).toBe('2026-11-25');
    expect(deplacerFocus('2026-11-18', 'Home')).toBe('2026-11-16');
    expect(deplacerFocus('2026-11-18', 'End')).toBe('2026-11-22');
    expect(deplacerFocus('2026-11-30', 'PageDown')).toBe('2026-12-30');
    expect(deplacerFocus('2026-03-31', 'PageUp')).toBe('2026-02-28');
    expect(deplacerFocus('2026-11-18', 'a')).toBeNull();
    expect(deplacerFocus('2099-12-31', 'ArrowRight')).toBeNull();
  });
});

describe('événements par jour', () => {
  const jours = joursDeGrille(grilleMois('2026-11-10'));

  it('affiche un événement de plusieurs jours sur chacun de ses jours', () => {
    const r = evenementsParJour([{ id: 'e1', date: '2026-11-10', dateFin: '2026-11-12', libelle: 'Séminaire' }], jours);
    expect(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((d) => r[d]?.length)).toEqual([0, 1, 1, 1, 0]);
  });

  it('rogne les événements qui débordent de la grille et ignore les dates invalides', () => {
    const r = evenementsParJour(
      [
        { id: 'long', date: '2026-10-01', dateFin: '2026-12-31', libelle: 'Long' },
        { id: 'faux', date: '2026-02-30', libelle: 'Faux' },
      ],
      jours,
    );
    expect(Object.values(r).every((l) => l.map((e) => e.id).join() === 'long')).toBe(true);
    expect(Object.keys(r)).toEqual(jours);
  });

  it("traite une fin invalide ou antérieure comme un événement d'un jour", () => {
    expect(finEvenement({ date: '2026-11-10', dateFin: '2026-11-09' })).toBe('2026-11-10');
    expect(finEvenement({ date: '2026-11-10', dateFin: 'n’importe quoi' })).toBe('2026-11-10');
    expect(finEvenement({ date: '2026-11-10' })).toBe('2026-11-10');
  });

  it('trie : plus longs d’abord, puis libellé', () => {
    const r = evenementsParJour(
      [
        { id: 'b', date: '2026-11-10', libelle: 'Bravo' },
        { id: 'a', date: '2026-11-10', libelle: 'Alpha' },
        { id: 'l', date: '2026-11-10', dateFin: '2026-11-11', libelle: 'Zulu' },
      ],
      jours,
    );
    expect(r['2026-11-10']?.map((e) => e.id)).toEqual(['l', 'a', 'b']);
  });

  it('limite et résume le surplus', () => {
    expect(limiterEvenements([1, 2, 3, 4, 5], 3)).toEqual({ visibles: [1, 2, 3], restants: 2 });
    expect(limiterEvenements([1], 3)).toEqual({ visibles: [1], restants: 0 });
    expect(libelleAutres(1)).toBe('+1 autre');
    expect(libelleAutres(2)).toBe('+2 autres');
  });

  it('libellé accessible avec la période', () => {
    expect(libelleEvenementAccessible({ id: 'x', date: '2026-11-10', libelle: 'Réunion' })).toBe('Réunion');
    expect(libelleEvenementAccessible({ id: 'x', date: '2026-11-10', dateFin: '2026-11-12', libelle: 'Séminaire' })).toBe(
      'Séminaire, du mardi 10 novembre 2026 au jeudi 12 novembre 2026',
    );
  });
});
