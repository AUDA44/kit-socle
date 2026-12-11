import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Historique, type EvenementHistorique } from './Historique';
import { analyserDate, grouperParJour } from './historiqueJours';

afterEach(cleanup);

const evenements: EvenementHistorique[] = [
  { date: '2026-03-03T09:15:00', auteur: 'Alice', action: 'a créé la fiche' },
  { date: '2026-03-04T14:32:00', auteur: 'Bob', action: 'a modifié le statut', details: <span>Brouillon vers Validé</span> },
  { date: '2026-03-03T17:40:00', auteur: 'Chloé', action: 'a ajouté un commentaire' },
  { date: 'pas une date', auteur: 'Dan', action: 'a importé' },
];

describe('grouperParJour', () => {
  it('regroupe par jour, du plus récent au plus ancien, dates illisibles en dernier', () => {
    const g = grouperParJour(evenements);
    expect(g.map((x) => x.jour)).toEqual(['2026-03-04', '2026-03-03', 'inconnue']);
    expect(g[1]?.evenements.map((e) => e.auteur)).toEqual(['Chloé', 'Alice']);
    expect(g[0]?.libelle).toBe('mercredi 4 mars 2026');
  });
  it("sait inverser l'ordre", () => {
    const g = grouperParJour(evenements, 'ancien-en-premier');
    expect(g.map((x) => x.jour)).toEqual(['2026-03-03', '2026-03-04', 'inconnue']);
    expect(g[0]?.evenements.map((e) => e.auteur)).toEqual(['Alice', 'Chloé']);
  });
  it('lit un jour seul en heure locale', () => {
    expect(analyserDate('2026-03-03')?.getDate()).toBe(3);
    expect(grouperParJour([{ date: '2026-03-03' }])[0]?.jour).toBe('2026-03-03');
  });
});

describe('Historique', () => {
  it('rend des listes ordonnées groupées par jour, dates en français', () => {
    render(<Historique evenements={evenements} libelle="Historique de la fiche" />);
    const racine = screen.getByRole('list', { name: 'Historique de la fiche' });
    expect(racine.tagName).toBe('OL');
    expect(screen.getByRole('heading', { name: 'mercredi 4 mars 2026' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'mardi 3 mars 2026' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Date inconnue' })).toBeTruthy();
    const jour3 = racine.querySelector('[data-jour="2026-03-03"]') as HTMLElement;
    const interne = within(jour3).getByRole('list');
    expect(interne.tagName).toBe('OL');
    expect(within(interne).getAllByRole('listitem')).toHaveLength(2);
    expect(within(interne).getAllByRole('listitem')[0]?.textContent).toContain('Chloé');
    expect(screen.getByText('Brouillon vers Validé')).toBeTruthy();
    expect(screen.getByText(/14:32/)).toBeTruthy();
  });

  it("affiche l'état vide", () => {
    render(<Historique evenements={[]} />);
    expect(screen.getByText('Aucun événement')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
