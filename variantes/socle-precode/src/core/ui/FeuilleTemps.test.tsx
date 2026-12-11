import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  caseVoisine,
  FeuilleTemps,
  formaterDemiJours,
  totauxFeuille,
  valeurDeTouche,
  valeurSuivante,
  type JourFeuilleTemps,
  type LigneFeuilleTemps,
} from './FeuilleTemps';

afterEach(cleanup);

const JOURS: JourFeuilleTemps[] = [
  { id: 'l', libelle: 'Lun.', detail: '21/12', nom: 'lundi 21 décembre', max: 1, motif: 'Congés l’après-midi' },
  { id: 'm', libelle: 'Mar.', detail: '22/12', nom: 'mardi 22 décembre', max: 2 },
  { id: 'me', libelle: 'Mer.', detail: '23/12', nom: 'mercredi 23 décembre', max: 0, motif: 'Jour non travaillé' },
  { id: 'j', libelle: 'Jeu.', detail: '24/12', nom: 'jeudi 24 décembre', max: 2 },
  { id: 'v', libelle: 'Ven.', detail: '25/12', nom: 'vendredi 25 décembre', max: 0, motif: 'Férié : Noël' },
];

const LIGNES: LigneFeuilleTemps[] = [
  {
    id: 'PRJ-011',
    titre: 'PRJ-011 · Supervision',
    libelle: 'PRJ-011 · Supervision',
    ton: 'chart-2',
    valeurs: [1, 2, 0, 0, 0],
    modifiable: true,
  },
  { id: 'PRJ-017', titre: 'PRJ-017', libelle: 'PRJ-017 · Pause', valeurs: [0, 0, 0, 1, 0], modifiable: false, motif: 'Projet en pause' },
  { id: 'AUTRE', titre: 'Autre activité', libelle: 'Autre activité', valeurs: [0, 0, 0, 0, 0], modifiable: true },
];

/** Feuille contrôlée, comme dans Ma semaine. */
function Feuille({ onChanger }: { onChanger?: (l: string, j: number, v: number) => void }) {
  const [lignes, setLignes] = useState(LIGNES);
  return (
    <FeuilleTemps
      jours={JOURS}
      lignes={lignes}
      libelle="Feuille de temps, semaine 2026-W52"
      capacite={5}
      erreursJours={[null, null, null, null, null]}
      colonneFin={{ titre: 'Reste à faire', rendu: (l) => <span data-testid={`fin-${l.id}`}>RAF</span> }}
      onChanger={(l, j, v) => {
        onChanger?.(l, j, v);
        setLignes((ls) => ls.map((x) => (x.id === l ? { ...x, valeurs: x.valeurs.map((y, i) => (i === j ? v : y)) } : x)));
      }}
    />
  );
}

describe('FeuilleTemps · calculs', () => {
  it('demi-journées affichées en jours ; valeur suivante bornée au plafond du jour', () => {
    expect(formaterDemiJours(0)).toBe('0 j');
    expect(formaterDemiJours(1)).toBe('0,5 j');
    expect(formaterDemiJours(9)).toBe('4,5 j');
    expect([0, 1, 2].map((v) => valeurSuivante(v, 2))).toEqual([1, 2, 0]);
    expect([0, 1].map((v) => valeurSuivante(v, 1))).toEqual([1, 0]);
    expect(valeurSuivante(0, 0)).toBe(0);
  });

  it('touches de saisie : 0, 5 (0,5 j), 1, +, −, Suppr, Espace ; une autre touche ne saisit rien', () => {
    expect(valeurDeTouche('1', 0, 2)).toBe(2);
    expect(valeurDeTouche('1', 0, 1)).toBe(1);
    expect(valeurDeTouche('5', 2, 2)).toBe(1);
    expect(valeurDeTouche('+', 2, 2)).toBe(2);
    expect(valeurDeTouche('-', 0, 2)).toBe(0);
    expect(valeurDeTouche('Delete', 2, 2)).toBe(0);
    expect(valeurDeTouche(' ', 1, 2)).toBe(2);
    expect(valeurDeTouche('a', 1, 2)).toBeNull();
  });

  it('déplacements : flèches bornées, Début / Fin du jour, Ctrl + Début / Fin de la ligne', () => {
    const b = { lignes: 3, jours: 5 };
    expect(caseVoisine('ArrowRight', false, { ligne: 0, jour: 4 }, b)).toEqual({ ligne: 0, jour: 4 });
    expect(caseVoisine('ArrowDown', false, { ligne: 1, jour: 2 }, b)).toEqual({ ligne: 2, jour: 2 });
    expect(caseVoisine('Home', false, { ligne: 1, jour: 3 }, b)).toEqual({ ligne: 1, jour: 0 });
    expect(caseVoisine('End', true, { ligne: 0, jour: 3 }, b)).toEqual({ ligne: 2, jour: 3 });
    expect(caseVoisine('x', false, { ligne: 0, jour: 0 }, b)).toBeNull();
  });

  it('totaux par jour et de la semaine', () => {
    expect(totauxFeuille(LIGNES, 5)).toEqual({ jours: [1, 2, 0, 1, 0], semaine: 4 });
  });
});

describe('FeuilleTemps · composant', () => {
  it('grille accessible : un seul arrêt de tabulation, noms complets des cases, lecture seule et jours bloqués dits', () => {
    render(<Feuille />);
    const grille = screen.getByRole('grid', { name: 'Feuille de temps, semaine 2026-W52' });
    const cases = within(grille)
      .getAllByRole('gridcell')
      .filter((c) => c.dataset.case);
    expect(cases.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(screen.getByTestId('feuille-case-PRJ-011-0').getAttribute('aria-label')).toBe(
      'PRJ-011 · Supervision, lundi 21 décembre : 0,5 j (0,5 j au plus, Congés l’après-midi)',
    );
    expect(screen.getByTestId('feuille-case-PRJ-017-3').getAttribute('aria-label')).toMatch(/Lecture seule : Projet en pause$/);
    expect(screen.getByTestId('feuille-case-PRJ-017-3').getAttribute('aria-readonly')).toBe('true');
    expect(screen.getByTestId('feuille-case-AUTRE-4').getAttribute('aria-label')).toContain('aucune saisie, Férié : Noël');
    expect(screen.getByText('Projet en pause')).toBeTruthy();
    expect(screen.getByTestId('fin-PRJ-011')).toBeTruthy();
    expect(screen.getByTestId('feuille-total-semaine').textContent).toBe('2 jsur 2,5 j');
  });

  it('clic : demi-journée suivante (0 → 0,5 → 1 → 0), bornée au jour ; jour bloqué et ligne en lecture seule sans effet', () => {
    const changer = vi.fn();
    render(<Feuille onChanger={changer} />);
    fireEvent.click(screen.getByTestId('feuille-case-AUTRE-1'));
    fireEvent.click(screen.getByTestId('feuille-case-AUTRE-1'));
    expect(screen.getByTestId('feuille-case-AUTRE-1').dataset.valeur).toBe('2');
    fireEvent.click(screen.getByTestId('feuille-case-AUTRE-1'));
    expect(screen.getByTestId('feuille-case-AUTRE-1').dataset.valeur).toBe('0');
    // Lundi : 0,5 j au plus (congés l'après-midi).
    fireEvent.click(screen.getByTestId('feuille-case-AUTRE-0'));
    fireEvent.click(screen.getByTestId('feuille-case-AUTRE-0'));
    expect(screen.getByTestId('feuille-case-AUTRE-0').dataset.valeur).toBe('0');
    changer.mockClear();
    fireEvent.click(screen.getByTestId('feuille-case-AUTRE-2'));
    fireEvent.click(screen.getByTestId('feuille-case-PRJ-017-3'));
    expect(changer).not.toHaveBeenCalled();
  });

  it('clavier : flèches déplacent le focus, chiffres saisissent, totaux recalculés', () => {
    render(<Feuille />);
    const depart = screen.getByTestId('feuille-case-PRJ-011-0');
    depart.focus();
    fireEvent.keyDown(depart, { key: 'ArrowDown' });
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('feuille-case-AUTRE-0'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });
    const mardi = screen.getByTestId('feuille-case-AUTRE-1');
    expect(document.activeElement).toBe(mardi);
    fireEvent.keyDown(mardi, { key: '1' });
    expect(mardi.dataset.valeur).toBe('2');
    expect(screen.getByTestId('feuille-total-jour-1').textContent).toBe('2 j');
    fireEvent.keyDown(mardi, { key: '5' });
    expect(mardi.dataset.valeur).toBe('1');
    fireEvent.keyDown(mardi, { key: 'Delete' });
    expect(mardi.dataset.valeur).toBe('0');
  });

  it('erreurs du plafond : total du jour signalé et message en texte sous la grille ; lecture seule entière ; état vide', () => {
    const { rerender } = render(
      <FeuilleTemps
        jours={JOURS}
        lignes={LIGNES}
        libelle="F"
        erreursJours={[null, 'Mardi : 1,5 j saisis, 1 j au plus.', null, null, null]}
      />,
    );
    expect(screen.getByTestId('feuille-total-jour-1').dataset.erreur).toBe('');
    expect(screen.getByRole('alert').textContent).toBe('Mardi : 1,5 j saisis, 1 j au plus.');
    rerender(<FeuilleTemps jours={JOURS} lignes={LIGNES} libelle="F" desactivee onChanger={() => undefined} />);
    expect(screen.getByTestId('feuille-case-AUTRE-1').getAttribute('aria-readonly')).toBe('true');
    rerender(<FeuilleTemps jours={JOURS} lignes={[]} libelle="F" vide={<p>Aucun projet</p>} />);
    expect(screen.getByText('Aucun projet')).toBeTruthy();
  });
});
