import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TableauPagine, type ColonneTableauPagine } from './TableauPagine';

afterEach(cleanup);

interface Ligne {
  id: string;
  nom: string;
  age: number;
}
const NOMS = ['Zoé', 'Alice', 'Éric', 'Bob'];
const lignes: Ligne[] = Array.from({ length: 60 }, (_, i) => ({
  id: `l${i + 1}`,
  nom: `${NOMS[i % 4]} ${i + 1}`,
  age: 20 + (i % 30),
}));
const colonnes: Array<ColonneTableauPagine<Ligne>> = [
  { cle: 'nom', entete: 'Nom', rendu: (l) => l.nom, triable: true },
  { cle: 'age', entete: 'Âge', rendu: (l) => l.age, triable: true, alignement: 'droite' },
  { cle: 'id', entete: 'Référence', rendu: (l) => l.id },
];

function monter(props: Partial<Parameters<typeof TableauPagine<Ligne>>[0]> = {}) {
  return render(<TableauPagine colonnes={colonnes} lignes={lignes} cleLigne={(l) => l.id} legende="Personnes" {...props} />);
}
const nomsAffiches = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]?.textContent);

describe('TableauPagine', () => {
  it('pagine : plage, boutons accessibles, taille de page', () => {
    monter();
    expect(screen.getByRole('table', { name: 'Personnes' })).toBeTruthy();
    expect(screen.getByTestId('plage-lignes').textContent).toBe('1–25 sur 60');
    const prec = screen.getByRole('button', { name: 'Page précédente' }) as HTMLButtonElement;
    const suiv = screen.getByRole('button', { name: 'Page suivante' }) as HTMLButtonElement;
    expect(prec.disabled).toBe(true);
    fireEvent.click(suiv);
    expect(screen.getByTestId('plage-lignes').textContent).toBe('26–50 sur 60');
    fireEvent.click(suiv);
    expect(screen.getByTestId('plage-lignes').textContent).toBe('51–60 sur 60');
    expect(suiv.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Lignes par page'), { target: { value: '10' } });
    expect(screen.getByTestId('plage-lignes').textContent).toBe('1–10 sur 60');
    expect(screen.getAllByRole('row')).toHaveLength(11);
  });

  it('trie par colonne avec aria-sort (croissant, décroissant, aucun)', () => {
    monter({ taillesPage: [100], tailleInitiale: 100 });
    const entete = screen.getByRole('columnheader', { name: /Âge/ });
    expect(entete.getAttribute('aria-sort')).toBe('none');
    expect(screen.getByRole('columnheader', { name: 'Référence' }).hasAttribute('aria-sort')).toBe(false);
    const bouton = within(entete).getByRole('button');
    fireEvent.click(bouton);
    expect(entete.getAttribute('aria-sort')).toBe('ascending');
    expect(screen.getAllByRole('row')[1]?.textContent).toContain('20');
    fireEvent.click(bouton);
    expect(entete.getAttribute('aria-sort')).toBe('descending');
    expect(within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole('cell')[1]?.textContent).toBe('49');
    fireEvent.click(bouton);
    expect(entete.getAttribute('aria-sort')).toBe('none');
    expect(nomsAffiches()[0]).toBe('Zoé 1');
  });

  it('les boutons de tri sont de vrais boutons atteignables au clavier', () => {
    monter();
    const bouton = within(screen.getByRole('columnheader', { name: /Nom/ })).getByRole('button') as HTMLButtonElement;
    expect(bouton.type).toBe('button');
    expect(bouton.tabIndex).not.toBe(-1);
    bouton.focus();
    expect(document.activeElement).toBe(bouton);
  });

  it('recherche texte : filtre, revient à la page 1 et affiche la plage', () => {
    monter({ recherchable: true });
    fireEvent.click(screen.getByRole('button', { name: 'Page suivante' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'eric' } });
    expect(screen.getByTestId('plage-lignes').textContent).toBe('1–15 sur 15');
    expect(nomsAffiches().every((n) => n?.startsWith('Éric'))).toBe(true);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'introuvable' } });
    expect(screen.getByText('Aucun résultat.')).toBeTruthy();
    expect(screen.getByTestId('plage-lignes').textContent).toBe('0 résultat');
  });

  it('sélection : case par ligne et « tout sélectionner » de la page', () => {
    const changer = vi.fn();
    monter({ selectionnable: true, onSelectionChange: changer, libelleLigne: (l) => `Choisir ${l.nom}` });
    const tout = screen.getByLabelText('Sélectionner toutes les lignes de la page') as HTMLInputElement;
    fireEvent.click(screen.getByLabelText('Choisir Zoé 1'));
    expect(changer).toHaveBeenLastCalledWith(new Set(['l1']));
    expect(tout.indeterminate).toBe(true);
    expect(screen.getByTestId('compteur-selection').textContent).toBe('1 ligne sélectionnée');
    fireEvent.click(tout);
    expect(tout.checked).toBe(true);
    expect(screen.getByTestId('compteur-selection').textContent).toBe('25 lignes sélectionnées');
    fireEvent.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(tout.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Page précédente' }));
    fireEvent.click(tout);
    expect(screen.getByTestId('compteur-selection').textContent).toBe('Aucune ligne sélectionnée');
  });

  it('première colonne figée en option', () => {
    monter({ premiereColonneFigee: true });
    const cellule = within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole('cell')[0] as HTMLElement;
    expect(cellule.className).toContain('sticky');
    expect(within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole('cell')[1]?.className).not.toContain('sticky');
  });
});
