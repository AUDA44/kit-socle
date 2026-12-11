import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  blocsDeLignes,
  bornerPremiere,
  deplacementClavier,
  fenetrePour,
  GrilleCharge,
  premiereParDefaut,
  semainesVisibles,
  type CaseGrilleCharge,
  type ColonneGrilleCharge,
  type LigneGrilleCharge,
} from './GrilleCharge';

/** Largeur mesurée par la grille (ResizeObserver) : poste de 1 600 px par défaut, 13 semaines visibles. */
let largeur = 1600;
beforeEach(() => {
  largeur = 1600;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly rappel: ResizeObserverCallback) {}
      observe(target: Element) {
        this.rappel(
          [{ target, contentRect: new DOMRect(0, 0, largeur, 400) } as unknown as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        );
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const colonnes = (n: number, courante = 4): ColonneGrilleCharge[] =>
  Array.from({ length: n }, (_, i) => ({ id: `S${i + 1}`, libelle: `S${i + 1}`, info: `Semaine ${i + 1}`, courante: i === courante }));

const caseDe = (i: number, j: number): CaseGrilleCharge => ({
  texte: `${(i + j) % 6} j`,
  detail: 'sur 5 j',
  niveau: (['sous_charge', 'normale', 'surcharge', 'indisponible', 'absent'] as const)[(i + j) % 5]!,
  proposee: (i + j) % 7 === 0,
  absence: j === 2 ? 'validee' : j === 3 ? 'a_valider' : null,
  libelle: `Personne ${i}, semaine ${j + 1}`,
});

function lignes(n: number, cols: readonly ColonneGrilleCharge[], groupe?: (i: number) => string): LigneGrilleCharge[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    libelle: `Personne ${i}`,
    titre: `Personne ${i}`,
    ...(groupe ? { groupe: groupe(i) } : {}),
    cases: new Map(cols.map((c, j) => [c.id, caseDe(i, j)])),
  }));
}

describe('GrilleCharge · calculs', () => {
  it('fenêtre bornée, première colonne par défaut (une avant la courante), semaines visibles selon la largeur', () => {
    expect(bornerPremiere(-3, 13, 40)).toBe(0);
    expect(bornerPremiere(35, 13, 40)).toBe(27);
    expect(bornerPremiere(5, 13, 10)).toBe(0);
    expect(premiereParDefaut(colonnes(40, 4), 13)).toBe(3);
    expect(premiereParDefaut(colonnes(40, 39), 13)).toBe(27);
    expect(premiereParDefaut(colonnes(40, -1), 13)).toBe(0);
    expect(semainesVisibles(0, 13)).toBe(13);
    expect(semainesVisibles(240 + 60 * 9 + 10, 13)).toBe(9);
    expect(semainesVisibles(300, 13)).toBe(6);
    expect(semainesVisibles(5000, 13)).toBe(13);
  });

  it('la fenêtre suit la colonne active : inchangée si visible, décalée juste assez au bord', () => {
    expect(fenetrePour(5, 3, 13, 40)).toBe(3);
    expect(fenetrePour(16, 3, 13, 40)).toBe(4);
    expect(fenetrePour(2, 3, 13, 40)).toBe(2);
    expect(fenetrePour(39, 0, 13, 40)).toBe(27);
  });

  it.each([
    ['ArrowRight', false, { ligne: 1, colonne: 3 }],
    ['ArrowLeft', false, { ligne: 1, colonne: 1 }],
    ['ArrowDown', false, { ligne: 2, colonne: 2 }],
    ['ArrowUp', false, { ligne: 0, colonne: 2 }],
    ['PageDown', false, { ligne: 11, colonne: 2 }],
    ['PageUp', false, { ligne: 0, colonne: 2 }],
    ['Home', false, { ligne: 1, colonne: 0 }],
    ['End', false, { ligne: 1, colonne: 39 }],
    ['Home', true, { ligne: 0, colonne: 2 }],
    ['End', true, { ligne: 44, colonne: 2 }],
  ] as const)('touche %s (Ctrl %s)', (touche, ctrl, attendu) => {
    expect(deplacementClavier(touche, ctrl, { ligne: 1, colonne: 2 }, { lignes: 45, colonnes: 40 })).toEqual(attendu);
  });

  it('touches sans effet, bornes : rien ou la case extrême', () => {
    expect(deplacementClavier('a', false, { ligne: 0, colonne: 0 }, { lignes: 2, colonnes: 2 })).toBeNull();
    expect(deplacementClavier('ArrowLeft', false, { ligne: 0, colonne: 0 }, { lignes: 2, colonnes: 2 })).toEqual({ ligne: 0, colonne: 0 });
    expect(deplacementClavier('ArrowDown', false, { ligne: 1, colonne: 0 }, { lignes: 2, colonnes: 2 })).toEqual({ ligne: 1, colonne: 0 });
  });

  it('blocs : groupes dans l’ordre donné, lignes sans groupe connu à la fin, groupes vides retirés', () => {
    const l = [{ id: 'a', groupe: 'Bureau' }, { id: 'b', groupe: 'Atelier' }, { id: 'c' }, { id: 'd', groupe: 'X' }];
    expect(
      blocsDeLignes(l, [{ id: 'Atelier' }, { id: 'Bureau' }, { id: 'Magasin' }]).map((b) => [b.groupe, b.lignes.map((x) => x.id)]),
    ).toEqual([
      ['Atelier', ['b']],
      ['Bureau', ['a']],
      [null, ['c', 'd']],
    ]);
    expect(blocsDeLignes(l, undefined)).toEqual([{ groupe: null, lignes: l }]);
  });
});

describe('GrilleCharge · rendu', () => {
  it('rendu limité : 13 semaines visibles sur 40 et 60 lignes d’abord ; « Afficher les lignes suivantes »', () => {
    const cols = colonnes(40);
    render(<GrilleCharge lignes={lignes(70, cols)} colonnes={cols} libelle="Plan" />);
    expect(screen.getAllByRole('columnheader')).toHaveLength(14);
    expect(screen.getAllByTestId(/^grille-ligne-/)).toHaveLength(60);
    expect(screen.getByTestId('grille-periode').textContent).toBe('S4 à S16 · 4–16 sur 40 semaines');
    fireEvent.click(screen.getByTestId('grille-afficher-plus'));
    expect(screen.getAllByTestId(/^grille-ligne-/)).toHaveLength(70);
  });

  it('largeur réduite (800 px) : 9 semaines visibles, la fenêtre garde la semaine du jour', () => {
    largeur = 800;
    const cols = colonnes(40, 4);
    render(<GrilleCharge lignes={lignes(2, cols)} colonnes={cols} libelle="Plan" />);
    expect(screen.getAllByRole('columnheader')).toHaveLength(10);
    expect(screen.getByTestId('grille-periode').textContent).toBe('S4 à S12 · 4–12 sur 40 semaines');
  });

  it('chaque case : nom accessible, niveau, hachures, pastille d’absence ; texte secondaire masqué en mode compact', () => {
    const cols = colonnes(13, 0);
    const { rerender } = render(<GrilleCharge lignes={lignes(2, cols)} colonnes={cols} libelle="Plan" />);
    const c = screen.getByTestId('case-p0-S3');
    expect(c.getAttribute('aria-label')).toBe('Personne 0, semaine 3');
    expect(c.getAttribute('data-niveau')).toBe('surcharge');
    expect(c.textContent).toBe('2 j');
    expect(c.children).toHaveLength(0); // une case = une cellule (sobriété) : détail et pastille en pseudo-éléments
    expect(c.getAttribute('data-detail')).toBe('sur 5 j');
    expect(c.getAttribute('data-absence')).toBe('validee');
    expect(screen.getByTestId('case-p0-S4').getAttribute('data-absence')).toBe('a_valider');
    expect(screen.getByTestId('case-p0-S1').hasAttribute('data-proposee')).toBe(true);
    rerender(<GrilleCharge lignes={lignes(2, cols)} colonnes={cols} libelle="Plan" compact />);
    expect(screen.getByTestId('case-p0-S3').hasAttribute('data-detail')).toBe(false);
    // Légende : niveaux écrits en toutes lettres, hachures et absences expliquées.
    const legende = screen.getByTestId('grille-legende').textContent ?? '';
    for (const t of ['Sous-charge', 'Normale', 'Surcharge', 'Absent', 'Proposée', 'Absence validée', 'Absence à valider'])
      expect(legende).toContain(t);
  });

  it('groupes et lignes de total : en-tête de groupe, total non focalisable et jamais ouvert', () => {
    const cols = colonnes(13, 0);
    const l = lignes(3, cols, (i) => (i < 2 ? 'Atelier' : 'Bureau'));
    const total: LigneGrilleCharge = {
      id: 'total-Atelier',
      groupe: 'Atelier',
      total: true,
      libelle: 'Total',
      titre: 'Total',
      cases: new Map(cols.map((c) => [c.id, { texte: '90 %', niveau: 'normale', libelle: 'Total 90 %' } as CaseGrilleCharge])),
    };
    const onActiver = vi.fn();
    render(
      <GrilleCharge
        lignes={[total, ...l]}
        colonnes={cols}
        groupes={[
          { id: 'Atelier', libelle: 'Équipe Nord', ton: 'chart-1' },
          { id: 'Bureau', libelle: 'Équipe Sud', ton: 'chart-2' },
        ]}
        libelle="Plan"
        onActiver={onActiver}
      />,
    );
    expect(within(screen.getByTestId('grille-groupe-Atelier')).getByText('Équipe Nord')).toBeTruthy();
    expect(screen.getByTestId('grille-groupe-Bureau').textContent).toContain('1 personne');
    const ligneTotal = screen.getByTestId('grille-ligne-total-Atelier');
    expect(ligneTotal.querySelectorAll('[tabindex]')).toHaveLength(0);
    fireEvent.click(within(ligneTotal).getAllByRole('gridcell')[0]!);
    expect(onActiver).not.toHaveBeenCalled();
  });

  it('clavier : un seul arrêt de tabulation ; flèches, la fenêtre suit au bord ; Ctrl+Fin ; Entrée et Espace ouvrent ; clic ouvre', () => {
    const cols = colonnes(40, 4);
    const onActiver = vi.fn();
    render(<GrilleCharge lignes={lignes(5, cols)} colonnes={cols} libelle="Plan" onActiver={onActiver} />);
    const focalisables = screen.getAllByRole('gridcell').filter((c) => c.getAttribute('tabindex') === '0');
    expect(focalisables).toHaveLength(1);
    expect(focalisables[0]!.dataset.case).toBe('p0|S4');
    focalisables[0]!.focus();
    fireEvent.keyDown(focalisables[0]!, { key: 'ArrowRight' });
    expect(document.activeElement?.getAttribute('data-case')).toBe('p0|S5');
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement?.getAttribute('data-case')).toBe('p0|S40');
    expect(screen.getByTestId('grille-periode').textContent).toBe('S28 à S40 · 28–40 sur 40 semaines');
    fireEvent.keyDown(document.activeElement!, { key: 'End', ctrlKey: true });
    expect(document.activeElement?.getAttribute('data-case')).toBe('p4|S40');
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(onActiver).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p4' }), expect.objectContaining({ id: 'S40' }));
    fireEvent.keyDown(document.activeElement!, { key: ' ' });
    expect(onActiver).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement?.getAttribute('data-case')).toBe('p4|S1');
    fireEvent.click(screen.getByTestId('case-p1-S2'));
    expect(onActiver).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p1' }), expect.objectContaining({ id: 'S2' }));
  });

  it('boutons : 4 semaines plus tard, plus tôt, retour à la semaine du jour (désactivés aux bornes)', () => {
    const cols = colonnes(40, 4);
    const onPremiere = vi.fn();
    render(<GrilleCharge lignes={lignes(1, cols)} colonnes={cols} libelle="Plan" onPremiere={onPremiere} />);
    expect((screen.getByTestId('grille-aujourdhui') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('grille-suivantes'));
    expect(onPremiere).toHaveBeenLastCalledWith(7);
    expect(screen.getByTestId('grille-periode').textContent).toContain('S8 à S20');
    fireEvent.click(screen.getByTestId('grille-precedentes'));
    fireEvent.click(screen.getByTestId('grille-precedentes'));
    expect(screen.getByTestId('grille-periode').textContent).toContain('S1 à S13');
    expect((screen.getByTestId('grille-precedentes') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('grille-aujourdhui'));
    expect(onPremiere).toHaveBeenLastCalledWith(3);
  });

  it('case active (fiche ouverte) marquée sélectionnée ; colonne du jour marquée ; aucune ligne → contenu « vide »', () => {
    const cols = colonnes(13, 2);
    const { rerender } = render(
      <GrilleCharge lignes={lignes(2, cols)} colonnes={cols} libelle="Plan" active={{ ligne: 'p1', colonne: 'S2' }} />,
    );
    expect(screen.getByTestId('case-p1-S2').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('case-p0-S2').getAttribute('aria-selected')).toBe('false');
    expect(document.querySelector('[data-courante]')?.getAttribute('data-colonne')).toBe('S3');
    rerender(<GrilleCharge lignes={[]} colonnes={cols} libelle="Plan" vide={<p>Rien</p>} />);
    expect(screen.getByText('Rien')).toBeTruthy();
    expect(screen.queryByRole('grid')).toBeNull();
  });

  it('performance : 45 personnes × 40 semaines, rendu initial sous le seuil « affichageMs » (jsdom, plus lent qu’un navigateur)', () => {
    const { affichageMs } = JSON.parse(readFileSync('package.json', 'utf8')).controles.seuilsPerformance as { affichageMs: number };
    const cols = colonnes(40, 4);
    const l = lignes(45, cols, (i) => ['Atelier', 'Bureau', 'Magasin'][i % 3]!);
    const t0 = performance.now();
    render(
      <GrilleCharge
        lignes={l}
        colonnes={cols}
        groupes={[
          { id: 'Atelier', libelle: 'Atelier' },
          { id: 'Bureau', libelle: 'Bureau' },
          { id: 'Magasin', libelle: 'Magasin' },
        ]}
        libelle="Plan"
      />,
    );
    const duree = performance.now() - t0;
    expect(screen.getAllByRole('gridcell')).toHaveLength(45 * 13);
    expect(duree).toBeLessThan(affichageMs);
  });
});
