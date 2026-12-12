import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Table, TexteSouple, type ColonneTable } from './Table';

afterEach(cleanup);

interface Ligne {
  ref: string;
  nom: string;
  montant: number;
}

const LIGNES: Ligne[] = [
  { ref: 'A-2', nom: 'Bêta', montant: 30 },
  { ref: 'A-1', nom: 'alpha', montant: 10 },
  { ref: 'A-3', nom: 'Gamma', montant: 20 },
];

const COLONNES: ColonneTable<Ligne>[] = [
  { cle: 'ref', entete: 'Réf.', mono: true, rendu: (l) => l.ref },
  { cle: 'nom', entete: 'Nom', triable: true, rendu: (l) => l.nom },
  { cle: 'montant', entete: 'Montant', triable: true, alignement: 'droite', rendu: (l) => String(l.montant) },
];

const refs = () =>
  screen
    .getAllByRole('row')
    .slice(1, 4)
    .map((r) => within(r).getAllByRole('cell')[0]?.textContent);

describe('Table', () => {
  it('trie par colonne (croissant, décroissant, aucun) avec aria-sort et signale l’ordre affiché', () => {
    const onOrdre = vi.fn();
    render(<Table legende="Essai" colonnes={COLONNES} lignes={LIGNES} cleLigne={(l) => l.ref} onOrdre={onOrdre} />);
    expect(refs()).toEqual(['A-2', 'A-1', 'A-3']);
    fireEvent.click(screen.getByTestId('trier-nom'));
    expect(refs()).toEqual(['A-1', 'A-2', 'A-3']);
    expect(screen.getByRole('columnheader', { name: /Nom/ }).getAttribute('aria-sort')).toBe('ascending');
    expect(onOrdre).toHaveBeenLastCalledWith(['A-1', 'A-2', 'A-3']);
    fireEvent.click(screen.getByTestId('trier-montant'));
    fireEvent.click(screen.getByTestId('trier-montant'));
    expect(refs()).toEqual(['A-2', 'A-3', 'A-1']);
    fireEvent.click(screen.getByTestId('trier-montant'));
    expect(refs()).toEqual(['A-2', 'A-1', 'A-3']);
    expect(screen.getByRole('columnheader', { name: /Réf/ }).getAttribute('aria-sort')).toBeNull();
  });

  it('affiche le pied de totaux, les identifiants de ligne et ouvre une ligne au clavier', () => {
    const onLigne = vi.fn();
    render(
      <Table
        legende="Essai"
        colonnes={COLONNES}
        lignes={LIGNES}
        cleLigne={(l) => l.ref}
        testIdLigne={(l) => `ligne-${l.ref}`}
        onLigne={onLigne}
        triInitial={{ cle: 'montant', sens: 'asc' }}
        compacte
        pied={{ nom: 'Total', montant: '60' }}
      />,
    );
    expect(refs()).toEqual(['A-1', 'A-3', 'A-2']);
    expect(screen.getByTestId('table-pied').textContent).toBe('Total60');
    fireEvent.keyDown(screen.getByTestId('ligne-A-3'), { key: 'Enter' });
    expect(onLigne).toHaveBeenCalledWith(LIGNES[2]);
    expect(screen.getByTestId('ligne-A-3').querySelector('td')?.className).toContain('whitespace-nowrap');
  });

  it('colonnes tertiaires : marquées pour la requête de conteneur (masquées sous 1 400 px de tableau)', () => {
    const colonnes = COLONNES.map((c) => (c.cle === 'nom' ? { ...c, tertiaire: true } : c));
    render(<Table colonnes={colonnes} lignes={LIGNES} cleLigne={(l) => l.ref} legende="Test" data-testid="t" />);
    expect(screen.getByTestId('t').className).toContain('table-colonnes-secondaires');
    expect(screen.getByRole('columnheader', { name: /Nom/ }).className).toContain('col-tertiaire');
    expect(screen.getByText('alpha').closest('td')?.className).toContain('col-tertiaire');
  });
  it('colonnes secondaires : marquées pour la requête de conteneur (en-tête, cellules, pied) ; sinon aucun conteneur', () => {
    const colonnes = COLONNES.map((c) => (c.cle === 'nom' ? { ...c, secondaire: true } : c));
    render(<Table legende="Essai" colonnes={colonnes} lignes={LIGNES} cleLigne={(l) => l.ref} pied={{ nom: 'Total' }} data-testid="t" />);
    expect(screen.getByTestId('t').className).toContain('table-colonnes-secondaires');
    expect(screen.getByRole('columnheader', { name: /Nom/ }).className).toContain('col-secondaire');
    expect(screen.getByText('alpha').closest('td')?.className).toContain('col-secondaire');
    expect(screen.getByText('Total').closest('td')?.className).toContain('col-secondaire');
    expect(screen.getByText('A-1').closest('td')?.className).not.toContain('col-secondaire');
    cleanup();
    render(<Table legende="Essai" colonnes={COLONNES} lignes={LIGNES} cleLigne={(l) => l.ref} data-testid="t" />);
    expect(screen.getByTestId('t').className).not.toContain('table-colonnes-secondaires');
  });

  it('colonne souple : en-tête en part de la largeur ; TexteSouple borné (plancher, plafond), tronqué, en un seul élément', () => {
    const colonnes = COLONNES.map((c) =>
      c.cle === 'nom'
        ? {
            ...c,
            souple: 60,
            rendu: (l: Ligne) => (
              <TexteSouple min="6rem" max="13rem" title={l.nom}>
                {l.nom}
              </TexteSouple>
            ),
          }
        : c,
    );
    render(<Table legende="Essai" colonnes={colonnes} lignes={LIGNES} cleLigne={(l) => l.ref} />);
    expect(screen.getByRole('columnheader', { name: /Nom/ }).style.width).toBe('60%');
    expect(screen.getByRole('columnheader', { name: /Montant/ }).style.width).toBe('');
    const texte = screen.getByText('alpha');
    expect(texte.parentElement?.tagName).toBe('TD');
    expect(texte.getAttribute('title')).toBe('alpha');
    expect(texte.className).toContain('truncate');
    expect(texte.style.width).toBe('0px');
    expect(texte.style.minWidth).toBe('max(6rem, 100%)');
    expect(texte.style.maxWidth).toBe('13rem');
  });

  it('serrée : espacement horizontal de 8 px (en-têtes, cellules, pied) au lieu de 12', () => {
    render(<Table legende="Essai" colonnes={COLONNES} lignes={LIGNES} cleLigne={(l) => l.ref} pied={{ nom: 'Total' }} serree />);
    for (const el of [
      screen.getByRole('columnheader', { name: /Nom/ }),
      screen.getByText('alpha').closest('td'),
      screen.getByText('Total').closest('td'),
    ])
      expect(el?.className.split(' ')).toEqual(expect.arrayContaining(['px-2']));
    cleanup();
    render(<Table legende="Essai" colonnes={COLONNES} lignes={LIGNES} cleLigne={(l) => l.ref} />);
    expect(screen.getByText('alpha').closest('td')?.className.split(' ')).toEqual(expect.arrayContaining(['px-3']));
  });

  it('sans ligne : contenu vide et pas de pied', () => {
    render(<Table legende="Essai" colonnes={COLONNES} lignes={[]} cleLigne={(l) => l.ref} vide="Rien" pied={{ montant: '0' }} />);
    expect(screen.getByText('Rien')).toBeTruthy();
    expect(screen.queryByTestId('table-pied')).toBeNull();
  });

  it('limite : rend les premières lignes triées, « Afficher N de plus », ordre et pied sur toutes, ligne active visible', () => {
    const lignes = Array.from({ length: 7 }, (_, i) => ({ ref: `L-${i + 1}`, nom: `n${i}`, montant: 70 - i * 10 }));
    const onOrdre = vi.fn();
    render(
      <Table
        legende="Essai"
        colonnes={COLONNES}
        lignes={lignes}
        cleLigne={(l) => l.ref}
        triInitial={{ cle: 'montant', sens: 'asc' }}
        onOrdre={onOrdre}
        limite={3}
        pied={{ montant: 'tot' }}
      />,
    );
    const visibles = () =>
      screen
        .getAllByRole('row')
        .filter((r) => /^L-/.test(r.textContent ?? ''))
        .map((r) => r.textContent?.slice(0, 3));
    expect(visibles()).toEqual(['L-7', 'L-6', 'L-5']);
    expect(onOrdre).toHaveBeenLastCalledWith(['L-7', 'L-6', 'L-5', 'L-4', 'L-3', 'L-2', 'L-1']);
    expect(screen.getByTestId('table-pied')).toBeTruthy();
    const plus = screen.getByTestId('table-afficher-plus');
    expect(plus.textContent).toContain('Afficher 3 de plus');
    expect(plus.textContent).toContain('3 sur 7');
    fireEvent.click(plus);
    expect(visibles()).toHaveLength(6);
    expect(screen.getByTestId('table-afficher-plus').textContent).toContain('Afficher 1 de plus');
    fireEvent.click(screen.getByTestId('table-afficher-plus'));
    expect(visibles()).toHaveLength(7);
    expect(screen.queryByTestId('table-afficher-plus')).toBeNull();
    cleanup();
    render(<Table legende="Essai" colonnes={COLONNES} lignes={lignes} cleLigne={(l) => l.ref} limite={2} ligneActive="L-5" />);
    expect(visibles()).toEqual(['L-1', 'L-2', 'L-3', 'L-4', 'L-5']);
  });

  it('limite : après « Afficher N de plus », le focus clavier passe sur la première ligne dépliée', () => {
    const lignes = Array.from({ length: 5 }, (_, i) => ({ ref: `L-${i + 1}`, nom: `n${i}`, montant: i }));
    const ligne = (ref: string) => screen.getAllByRole('row').find((r) => r.textContent?.startsWith(ref));
    // Lignes non cliquables : la première ligne dépliée reçoit le focus (tabindex -1, hors ordre de tabulation).
    render(<Table legende="Essai" colonnes={COLONNES} lignes={lignes} cleLigne={(l) => l.ref} limite={2} />);
    const plus = screen.getByTestId('table-afficher-plus');
    plus.focus();
    fireEvent.click(plus);
    expect(document.activeElement).toBe(ligne('L-3'));
    expect(ligne('L-3')?.getAttribute('tabindex')).toBe('-1');
    expect(ligne('L-1')?.hasAttribute('tabindex')).toBe(false);
    // Dernier clic : le bouton disparaît, le focus ne retombe pas sur la page.
    fireEvent.click(screen.getByTestId('table-afficher-plus'));
    expect(screen.queryByTestId('table-afficher-plus')).toBeNull();
    expect(document.activeElement).toBe(ligne('L-5'));
    cleanup();
    // Lignes cliquables : la ligne dépliée est déjà dans l'ordre de tabulation.
    render(<Table legende="Essai" colonnes={COLONNES} lignes={lignes} cleLigne={(l) => l.ref} limite={4} onLigne={vi.fn()} />);
    fireEvent.click(screen.getByTestId('table-afficher-plus'));
    expect(document.activeElement).toBe(ligne('L-5'));
    expect(ligne('L-5')?.getAttribute('tabindex')).toBe('0');
  });
});
