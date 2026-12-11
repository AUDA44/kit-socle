import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalendrierMois, type EvenementCalendrier } from './CalendrierMois';

afterEach(cleanup);

const AUJOURDHUI = '2026-11-18';
const cellule = (date: string) => document.querySelector<HTMLElement>(`[data-date="${date}"]`) as HTMLElement;
const titre = () => screen.getByTestId('calendrier-titre').textContent;

const EVENEMENTS: EvenementCalendrier[] = [
  { id: 'e1', date: '2026-11-10', libelle: 'Réunion', ton: 'info' },
  { id: 'e2', date: '2026-11-17', dateFin: '2026-11-19', libelle: 'Séminaire', ton: 'succes' },
];

describe('CalendrierMois', () => {
  it('affiche une grille accessible : en-têtes lundi → dimanche, mois, aujourd’hui et week-ends atténués', () => {
    render(<CalendrierMois aujourdhui={AUJOURDHUI} />);
    expect(titre()).toBe('novembre 2026');
    const grille = screen.getByRole('grid');
    expect(grille.getAttribute('aria-labelledby')).toBe(screen.getByTestId('calendrier-titre').id);
    const entetes = within(grille).getAllByRole('columnheader');
    expect(entetes.map((e) => e.getAttribute('aria-label'))).toEqual([
      'lundi',
      'mardi',
      'mercredi',
      'jeudi',
      'vendredi',
      'samedi',
      'dimanche',
    ]);
    expect(within(grille).getAllByRole('row')).toHaveLength(7); // en-tête + 6 semaines
    expect(within(grille).getAllByRole('gridcell')).toHaveLength(42);
    expect(cellule(AUJOURDHUI).getAttribute('aria-current')).toBe('date');
    expect(cellule('2026-11-17').getAttribute('aria-current')).toBeNull();
    expect(cellule('2026-11-21').getAttribute('data-non-ouvre')).toBe('true');
    expect(cellule('2026-11-16').getAttribute('data-non-ouvre')).toBeNull();
    expect(cellule('2026-10-26').getAttribute('data-hors-mois')).toBe('true');
    expect(cellule('2026-11-16').getAttribute('data-hors-mois')).toBeNull();
    expect(cellule('2026-11-01').getAttribute('aria-label')).toContain('jour férié');
  });

  it('affiche les numéros de semaine ISO en option', () => {
    const { rerender } = render(<CalendrierMois aujourdhui={AUJOURDHUI} />);
    expect(screen.queryAllByRole('rowheader')).toHaveLength(0);
    rerender(<CalendrierMois aujourdhui={AUJOURDHUI} semainesIso />);
    const semaines = screen.getAllByRole('rowheader');
    expect(semaines.map((s) => s.getAttribute('aria-label'))).toEqual([
      'Semaine 44',
      'Semaine 45',
      'Semaine 46',
      'Semaine 47',
      'Semaine 48',
      'Semaine 49',
    ]);
    expect(screen.getByRole('columnheader', { name: 'Semaine' })).toBeTruthy();
  });

  it('navigue : mois précédent, suivant et aujourd’hui', () => {
    const onMoisChange = vi.fn();
    render(<CalendrierMois aujourdhui={AUJOURDHUI} onMoisChange={onMoisChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(titre()).toBe('décembre 2026');
    expect(onMoisChange).toHaveBeenLastCalledWith('2026-12-01');
    fireEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(titre()).toBe('octobre 2026');
    fireEvent.click(screen.getByRole('button', { name: "Aujourd'hui" }));
    expect(titre()).toBe('novembre 2026');
    expect(onMoisChange).toHaveBeenLastCalledWith('2026-11-01');
  });

  it('sélectionne un jour au clic et au clavier (aria-selected, onJour)', () => {
    const onJour = vi.fn();
    render(<CalendrierMois aujourdhui={AUJOURDHUI} onJour={onJour} />);
    fireEvent.click(cellule('2026-11-12'));
    expect(onJour).toHaveBeenCalledWith('2026-11-12');
    expect(cellule('2026-11-12').getAttribute('aria-selected')).toBe('true');
    expect(cellule('2026-11-13').getAttribute('aria-selected')).toBe('false');
    fireEvent.keyDown(cellule('2026-11-12'), { key: 'Enter' });
    fireEvent.keyDown(cellule('2026-11-12'), { key: ' ' });
    expect(onJour).toHaveBeenCalledTimes(3);
  });

  it('respecte une sélection contrôlée', () => {
    render(<CalendrierMois aujourdhui={AUJOURDHUI} selection="2026-11-03" />);
    expect(cellule('2026-11-03').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(cellule('2026-11-05'));
    expect(cellule('2026-11-03').getAttribute('aria-selected')).toBe('true');
  });

  it('naviguer aux flèches, Début/Fin, PageUp/PageDown, avec roving tabindex et focus déplacé', () => {
    render(<CalendrierMois aujourdhui={AUJOURDHUI} />);
    expect(cellule(AUJOURDHUI).tabIndex).toBe(0);
    expect(cellule('2026-11-17').tabIndex).toBe(-1);
    cellule(AUJOURDHUI).focus();
    fireEvent.keyDown(cellule(AUJOURDHUI), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cellule('2026-11-19'));
    expect(cellule('2026-11-19').tabIndex).toBe(0);
    expect(cellule(AUJOURDHUI).tabIndex).toBe(-1);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(cellule('2026-11-26'));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' });
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(cellule(AUJOURDHUI));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(cellule('2026-11-16'));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(cellule('2026-11-22'));
  });

  it('change de mois en sortant du mois aux flèches et avec PageUp/PageDown', () => {
    render(<CalendrierMois aujourdhui="2026-11-30" />);
    cellule('2026-11-30').focus();
    fireEvent.keyDown(cellule('2026-11-30'), { key: 'ArrowDown' });
    expect(titre()).toBe('décembre 2026');
    expect(document.activeElement).toBe(cellule('2026-12-07'));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'PageUp' });
    expect(titre()).toBe('novembre 2026');
    expect(document.activeElement).toBe(cellule('2026-11-07'));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'PageDown' });
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'PageDown' });
    expect(titre()).toBe('janvier 2027');
    expect(document.activeElement).toBe(cellule('2027-01-07'));
  });

  it('ignore les autres touches et celles des boutons internes', () => {
    render(<CalendrierMois aujourdhui={AUJOURDHUI} evenements={EVENEMENTS} />);
    fireEvent.keyDown(cellule(AUJOURDHUI), { key: 'a' });
    expect(cellule(AUJOURDHUI).tabIndex).toBe(0);
    fireEvent.keyDown(
      screen.getAllByRole('button', { name: 'Séminaire, du mardi 17 novembre 2026 au jeudi 19 novembre 2026' })[0] as HTMLElement,
      {
        key: 'ArrowRight',
      },
    );
    expect(cellule(AUJOURDHUI).tabIndex).toBe(0);
  });

  it('affiche les événements, y compris multi-jours sur chaque jour, et appelle onEvenement', () => {
    const onEvenement = vi.fn();
    const onJour = vi.fn();
    render(<CalendrierMois aujourdhui={AUJOURDHUI} evenements={EVENEMENTS} onEvenement={onEvenement} onJour={onJour} />);
    expect(within(cellule('2026-11-10')).getByText('Réunion')).toBeTruthy();
    for (const j of ['2026-11-17', '2026-11-18', '2026-11-19']) expect(within(cellule(j)).getByText('Séminaire')).toBeTruthy();
    expect(within(cellule('2026-11-20')).queryByText('Séminaire')).toBeNull();
    expect(cellule('2026-11-18').getAttribute('aria-label')).toContain('1 événement');
    fireEvent.click(within(cellule('2026-11-18')).getByRole('button', { name: /Séminaire/ }));
    expect(onEvenement).toHaveBeenCalledWith(EVENEMENTS[1]);
    expect(onJour).not.toHaveBeenCalled();
  });

  it('résume le surplus en « +2 autres » qui ouvre le jour', () => {
    const evts: EvenementCalendrier[] = ['A', 'B', 'C', 'D', 'E'].map((l) => ({ id: l, date: '2026-11-10', libelle: `Evt ${l}` }));
    const onJour = vi.fn();
    render(<CalendrierMois aujourdhui={AUJOURDHUI} evenements={evts} onJour={onJour} />);
    const c = cellule('2026-11-10');
    expect(within(c).getByText('Evt C')).toBeTruthy();
    expect(within(c).queryByText('Evt D')).toBeNull();
    fireEvent.click(within(c).getByText('+2 autres'));
    expect(onJour).toHaveBeenCalledWith('2026-11-10');
  });

  it('démarre sur le mois indiqué', () => {
    render(<CalendrierMois aujourdhui={AUJOURDHUI} moisInitial="2027-02-14" />);
    expect(titre()).toBe('février 2027');
    expect(screen.getAllByRole('gridcell')).toHaveLength(28);
  });
});
