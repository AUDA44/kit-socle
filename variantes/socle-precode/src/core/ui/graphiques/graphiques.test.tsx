import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CarteChaleur,
  GraphiqueAnneau,
  GraphiqueBarres,
  GraphiqueBurndown,
  GraphiqueCourbe,
  GraphiqueEntonnoir,
  GraphiqueJauge,
  GraphiqueRadar,
  Sparkline,
  courbeIdeale,
  couleurSerie,
  formaterNombre,
  niveauJauge,
  PALETTE,
} from './index';

const TAILLE = { largeur: 600, hauteur: 300 };

beforeEach(() => {
  document.documentElement.dataset.animations = 'false';
});
afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.animations;
});

const mois = [
  { mois: 'Janvier', ventes: 1200, retours: 80 },
  { mois: 'Février', ventes: 1850.5, retours: 120 },
  { mois: 'Mars', ventes: 2400, retours: 60 },
];
const series = [
  { cle: 'ventes', libelle: 'Ventes' },
  { cle: 'retours', libelle: 'Retours' },
];

/** Vérifie la figure accessible : légende, tableau masqué et tracé caché aux lecteurs d'écran. */
function verifierAccessibilite(titre: string, entetes: string[]) {
  const figure = screen.getByRole('figure', { name: titre });
  const tableau = within(figure).getByRole('table', { name: `Données : ${titre}` });
  expect(tableau.className).toContain('sr-only');
  for (const entete of entetes) expect(within(tableau).getByRole('columnheader', { name: entete })).toBeTruthy();
  expect(figure.querySelector('[data-testid="graphique-trace"]')?.getAttribute('aria-hidden')).toBe('true');
  return { figure, tableau };
}

describe('thème', () => {
  it('fournit une palette de 8 couleurs issues des variables CSS, sans couleur en dur', () => {
    expect(PALETTE).toHaveLength(8);
    for (const c of PALETTE) expect(c).toMatch(/var\(--/);
    expect(couleurSerie(8)).toBe(PALETTE[0]);
    expect(couleurSerie(-1)).toBe(PALETTE[7]);
  });

  it('formate les nombres en français', () => {
    expect(formaterNombre(1234567.891)).toBe((1234567.891).toLocaleString('fr-FR', { maximumFractionDigits: 2 }));
    expect(formaterNombre(12, '€')).toBe('12 €');
    expect(formaterNombre(null)).toBe('—');
  });
});

describe('GraphiqueCourbe', () => {
  it('trace les séries, expose un tableau masqué et formate les valeurs en français', () => {
    const { container } = render(
      <GraphiqueCourbe titre="Ventes mensuelles" donnees={mois} cleX="mois" series={series} libelleX="Mois" taille={TAILLE} />,
    );
    const { tableau } = verifierAccessibilite('Ventes mensuelles', ['Mois', 'Ventes', 'Retours']);
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(2);
    expect(within(tableau).getByRole('cell', { name: formaterNombre(1850.5) })).toBeTruthy();
  });

  it('se rend aussi avec le ResponsiveContainer (sans taille fixe)', () => {
    const { container } = render(<GraphiqueCourbe titre="Auto" donnees={mois} cleX="mois" series={series} />);
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(2);
  });

  it('affiche un état vide sans donnée', () => {
    render(<GraphiqueCourbe titre="Ventes" donnees={[]} cleX="mois" series={series} messageVide="Rien ici." />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
    expect(screen.getByText('Rien ici.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('figure', { name: 'Ventes' })).toBeTruthy();
  });

  it('masque une série au clic sur la légende, puis la réaffiche', () => {
    const { container } = render(<GraphiqueCourbe titre="Ventes" donnees={mois} cleX="mois" series={series} taille={TAILLE} />);
    const bouton = screen.getByRole('button', { name: 'Retours' });
    expect(bouton.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(bouton);
    expect(bouton.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(1);
    fireEvent.click(bouton);
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(2);
  });

  it('appelle onSelection avec le point cliqué', () => {
    const onSelection = vi.fn();
    render(<GraphiqueCourbe titre="Ventes" donnees={mois} cleX="mois" series={[series[0]!]} taille={TAILLE} onSelection={onSelection} />);
    const points = screen.getAllByTestId('point-cliquable');
    expect(points).toHaveLength(3);
    fireEvent.click(points[1]!);
    expect(onSelection).toHaveBeenCalledWith(expect.objectContaining({ categorie: 'Février', serie: 'ventes', valeur: 1850.5 }));
  });

  it('trace des aires empilées', () => {
    const { container } = render(
      <GraphiqueCourbe titre="Aires" type="aire" empile donnees={mois} cleX="mois" series={series} taille={TAILLE} />,
    );
    expect(container.querySelectorAll('.recharts-area')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Ventes' }));
    expect(container.querySelectorAll('.recharts-area')).toHaveLength(1);
  });
});

describe('GraphiqueBarres', () => {
  it('trace des barres verticales groupées et horizontales empilées', () => {
    const { container, rerender } = render(<GraphiqueBarres titre="Barres" donnees={mois} cleX="mois" series={series} taille={TAILLE} />);
    verifierAccessibilite('Barres', ['Catégorie', 'Ventes', 'Retours']);
    expect(container.querySelectorAll('.recharts-bar')).toHaveLength(2);
    rerender(
      <GraphiqueBarres titre="Barres" orientation="horizontale" empile donnees={mois} cleX="mois" series={series} taille={TAILLE} />,
    );
    expect(container.querySelectorAll('.recharts-bar-rectangle').length).toBeGreaterThan(0);
  });

  it('affiche un état vide', () => {
    render(<GraphiqueBarres titre="Barres" donnees={[]} cleX="mois" series={series} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });

  it('masque une série et appelle onSelection au clic sur une barre', () => {
    const onSelection = vi.fn();
    const { container } = render(
      <GraphiqueBarres titre="Barres" donnees={mois} cleX="mois" series={series} taille={TAILLE} onSelection={onSelection} />,
    );
    fireEvent.click(container.querySelectorAll('.recharts-bar-rectangle')[0]!);
    expect(onSelection).toHaveBeenCalledWith(expect.objectContaining({ categorie: 'Janvier', serie: 'ventes', valeur: 1200 }));
    fireEvent.click(screen.getByRole('button', { name: 'Ventes' }));
    expect(container.querySelectorAll('.recharts-bar')).toHaveLength(1);
  });
});

describe('GraphiqueAnneau', () => {
  const parts = [
    { libelle: 'Ouverts', valeur: 30 },
    { libelle: 'Fermés', valeur: 70 },
  ];

  it('affiche le total au centre et le tableau masqué', () => {
    render(<GraphiqueAnneau titre="Tickets" parts={parts} taille={TAILLE} libelleTotal="tickets" />);
    const { figure } = verifierAccessibilite('Tickets', ['Part', 'Valeur', 'Proportion']);
    expect(within(figure).getByText('100')).toBeTruthy();
    expect(within(figure).getByText('tickets')).toBeTruthy();
  });

  it('retire la part masquée du total', () => {
    render(<GraphiqueAnneau titre="Tickets" parts={parts} taille={TAILLE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fermés' }));
    expect(screen.getByTestId('graphique-trace').textContent).toContain('30');
  });

  it('appelle onSelection au clic sur une part', () => {
    const onSelection = vi.fn();
    const { container } = render(<GraphiqueAnneau titre="Tickets" parts={parts} taille={TAILLE} onSelection={onSelection} />);
    fireEvent.click(container.querySelectorAll('.recharts-pie-sector')[1]!);
    expect(onSelection).toHaveBeenCalledWith({ categorie: 'Fermés', valeur: 70 });
  });

  it('affiche un état vide quand toutes les valeurs sont nulles', () => {
    render(<GraphiqueAnneau titre="Tickets" parts={[{ libelle: 'A', valeur: 0 }]} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });
});

describe('GraphiqueJauge', () => {
  it('choisit le niveau selon les seuils', () => {
    expect(niveauJauge(30).libelle).toBe('Critique');
    expect(niveauJauge(50).libelle).toBe('Critique');
    expect(niveauJauge(65).libelle).toBe('Attention');
    expect(niveauJauge(95).libelle).toBe('Satisfaisant');
  });

  it('affiche la valeur, le niveau et le tableau masqué', () => {
    render(<GraphiqueJauge titre="Taux de recette" valeur={65} taille={TAILLE} />);
    const { figure, tableau } = verifierAccessibilite('Taux de recette', ['Indicateur', 'Valeur', 'Niveau']);
    expect(within(tableau).getByRole('cell', { name: 'Attention' })).toBeTruthy();
    expect(within(figure).getAllByText(/65\s%/).length).toBeGreaterThan(0);
    expect(within(figure).getByRole('list', { name: 'Seuils' })).toBeTruthy();
  });

  it('accepte des seuils personnalisés et appelle onSelection', () => {
    const onSelection = vi.fn();
    const { container } = render(
      <GraphiqueJauge
        titre="Jauge"
        valeur={20}
        taille={TAILLE}
        seuils={[{ jusqua: 100, couleur: 'var(--accent)', libelle: 'Unique' }]}
        onSelection={onSelection}
      />,
    );
    fireEvent.click(container.querySelectorAll('.recharts-pie')[1]!.querySelector('.recharts-pie-sector')!);
    expect(onSelection).toHaveBeenCalledWith({ categorie: 'Unique', valeur: 20 });
  });

  it('affiche un état vide sans valeur', () => {
    render(<GraphiqueJauge titre="Jauge" valeur={null} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });
});

describe('GraphiqueEntonnoir', () => {
  const etapes = [
    { libelle: 'Visites', valeur: 1000 },
    { libelle: 'Inscrits', valeur: 400 },
    { libelle: 'Payants', valeur: 80 },
  ];

  it('trace les étapes avec le tableau masqué', () => {
    const { container } = render(<GraphiqueEntonnoir titre="Conversion" etapes={etapes} taille={TAILLE} />);
    const { tableau } = verifierAccessibilite('Conversion', ['Étape', 'Valeur', 'Part de la première étape']);
    expect(within(tableau).getByRole('cell', { name: /40\s%/ })).toBeTruthy();
    expect(container.querySelectorAll('.recharts-funnel-trapezoid')).toHaveLength(3);
  });

  it('masque une étape au clic sur la légende et appelle onSelection', () => {
    const onSelection = vi.fn();
    const { container } = render(<GraphiqueEntonnoir titre="Conversion" etapes={etapes} taille={TAILLE} onSelection={onSelection} />);
    fireEvent.click(container.querySelectorAll('.recharts-funnel-trapezoid')[1]!);
    expect(onSelection).toHaveBeenCalledWith({ categorie: 'Inscrits', valeur: 400 });
    fireEvent.click(screen.getByRole('button', { name: 'Payants' }));
    expect(container.querySelectorAll('.recharts-funnel-trapezoid')).toHaveLength(2);
  });

  it('affiche un état vide', () => {
    render(<GraphiqueEntonnoir titre="Conversion" etapes={[]} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });
});

describe('GraphiqueBurndown', () => {
  const points = [
    { libelle: 'J1', reel: 20, ideal: 20 },
    { libelle: 'J2', reel: 18, ideal: 10 },
    { libelle: 'J3', reel: null, ideal: 0 },
  ];

  it('calcule la courbe idéale linéaire', () => {
    expect(courbeIdeale(20, 3)).toEqual([20, 10, 0]);
    expect(courbeIdeale(5, 1)).toEqual([5]);
    expect(courbeIdeale(5, 0)).toEqual([]);
  });

  it('trace réel et idéal, avec le périmètre en burnup', () => {
    const { container, rerender } = render(<GraphiqueBurndown titre="Sprint 12" points={points} taille={TAILLE} />);
    verifierAccessibilite('Sprint 12', ['Jour', 'Reste à faire', 'Idéal']);
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(2);
    rerender(<GraphiqueBurndown titre="Sprint 12" mode="burnup" points={points.map((p) => ({ ...p, perimetre: 20 }))} taille={TAILLE} />);
    expect(screen.getByRole('button', { name: 'Réalisé' })).toBeTruthy();
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(3);
  });

  it('masque la série réelle et affiche un état vide sans point', () => {
    const { container, rerender } = render(<GraphiqueBurndown titre="Sprint" points={points} taille={TAILLE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reste à faire' }));
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(1);
    rerender(<GraphiqueBurndown titre="Sprint" points={[]} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });
});

describe('GraphiqueRadar', () => {
  const axes = [
    { axe: 'Qualité', a: 4, b: 3 },
    { axe: 'Délais', a: 2, b: 5 },
    { axe: 'Coût', a: 3, b: 3 },
  ];
  const sr = [
    { cle: 'a', libelle: 'Équipe A' },
    { cle: 'b', libelle: 'Équipe B' },
  ];

  it('trace les séries avec le tableau masqué', () => {
    const { container } = render(
      <GraphiqueRadar titre="Maturité" donnees={axes} cleAxe="axe" series={sr} taille={TAILLE} libelleAxe="Critère" />,
    );
    verifierAccessibilite('Maturité', ['Critère', 'Équipe A', 'Équipe B']);
    expect(container.querySelectorAll('.recharts-radar')).toHaveLength(2);
  });

  it('masque une série et appelle onSelection au clic sur un sommet', () => {
    const onSelection = vi.fn();
    const { container } = render(
      <GraphiqueRadar titre="Maturité" donnees={axes} cleAxe="axe" series={sr} taille={TAILLE} onSelection={onSelection} />,
    );
    fireEvent.click(screen.getAllByTestId('point-cliquable')[0]!);
    expect(onSelection).toHaveBeenCalledWith(expect.objectContaining({ categorie: 'Qualité', serie: 'a', valeur: 4 }));
    fireEvent.click(screen.getByRole('button', { name: 'Équipe B' }));
    expect(container.querySelectorAll('.recharts-radar')).toHaveLength(1);
  });

  it('affiche un état vide', () => {
    render(<GraphiqueRadar titre="Maturité" donnees={[]} cleAxe="axe" series={sr} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });
});

describe('CarteChaleur', () => {
  const lignes = ['Lun', 'Mar'];
  const colonnes = ['S1', 'S2'];
  const cellules = [
    { ligne: 'Lun', colonne: 'S1', valeur: 0 },
    { ligne: 'Lun', colonne: 'S2', valeur: 4 },
    { ligne: 'Mar', colonne: 'S1', valeur: 8 },
    { ligne: 'Mar', colonne: 'S2', valeur: null },
  ];

  it('rend une grille accessible avec en-têtes et valeurs lisibles', () => {
    render(<CarteChaleur titre="Activité" lignes={lignes} colonnes={colonnes} cellules={cellules} libelleLignes="Jour" />);
    const figure = screen.getByRole('figure', { name: 'Activité' });
    const table = within(figure).getByRole('table', { name: 'Carte de chaleur : Activité' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['Jour', 'S1', 'S2']);
    expect(within(table).getByRole('rowheader', { name: 'Mar' })).toBeTruthy();
    expect(within(table).getByText('Pas de donnée')).toBeTruthy();
    const intensites = [...table.querySelectorAll('[data-intensite]')].map((e) => e.getAttribute('data-intensite'));
    expect(intensites).toEqual(['12', '52', '92', '0']);
  });

  it('appelle onSelection au clic sur une cellule renseignée', () => {
    const onSelection = vi.fn();
    render(<CarteChaleur titre="Activité" lignes={lignes} colonnes={colonnes} cellules={cellules} onSelection={onSelection} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mar, S1 : 8' }));
    expect(onSelection).toHaveBeenCalledWith({ categorie: 'S1', serie: 'Mar', valeur: 8 });
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('affiche un état vide', () => {
    render(<CarteChaleur titre="Activité" lignes={lignes} colonnes={colonnes} cellules={[]} />);
    expect(screen.getByTestId('graphique-vide')).toBeTruthy();
  });
});

describe('Sparkline', () => {
  it('trace une mini-courbe nommée', () => {
    const { container } = render(<Sparkline valeurs={[1, 3, 2, 5]} />);
    const svg = screen.getByRole('img');
    expect(svg.getAttribute('aria-label')).toMatch(/^Évolution de 1 à 5$/);
    expect(container.querySelectorAll('path').length).toBeGreaterThanOrEqual(1);
  });

  it('utilise le libellé fourni, accepte un seul point et ne rend rien sans donnée', () => {
    const { container, rerender } = render(<Sparkline valeurs={[4]} libelle="Charge" />);
    expect(screen.getByRole('img', { name: 'Charge' })).toBeTruthy();
    expect(container.querySelector('circle')).toBeTruthy();
    rerender(<Sparkline valeurs={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
