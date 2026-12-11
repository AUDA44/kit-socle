import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Kanban, type ColonneKanban } from './Kanban';

afterEach(cleanup);

interface Tache {
  id: string;
  titre: string;
  col: string;
}

const COLONNES: ColonneKanban[] = [
  { id: 'todo', titre: 'À faire' },
  { id: 'doing', titre: 'En cours', limite: 1 },
  { id: 'done', titre: 'Terminé' },
];

const TACHES: Tache[] = [
  { id: 't1', titre: 'Écrire', col: 'todo' },
  { id: 't2', titre: 'Relire', col: 'doing' },
];

interface ExempleProps {
  initiales?: Tache[];
  peutDeplacer?: (t: Tache, vers: string) => string | null;
  onDeplacer?: (t: Tache, vers: string) => void;
}

function Exemple({ initiales = TACHES, peutDeplacer, onDeplacer }: ExempleProps) {
  const [taches, setTaches] = useState(initiales);
  return (
    <Kanban
      libelle="Tâches"
      colonnes={COLONNES}
      cartes={taches}
      colonneDe={(t) => t.col}
      cleCarte={(t) => t.id}
      libelleCarte={(t) => t.titre}
      rendreCarte={(t) => <span>{t.titre}</span>}
      peutDeplacer={peutDeplacer}
      onDeplacer={(t, vers) => {
        onDeplacer?.(t, vers);
        setTaches((l) => l.map((x) => (x.id === t.id ? { ...x, col: vers } : x)));
      }}
    />
  );
}

const colonne = (id: string) => screen.getByTestId(`kanban-colonne-${id}`);
const carte = (nom: string) => screen.getByRole('group', { name: nom });
const poignee = (nom: string) => screen.getByRole('button', { name: `Déplacer ${nom} au clavier` });
const annonce = () => screen.getByTestId('kanban-annonce').textContent;

describe('Kanban', () => {
  it('place les cartes, affiche compteurs, limite et état vide par colonne', () => {
    render(<Exemple />);
    expect(within(colonne('todo')).getByText('Écrire')).toBeTruthy();
    expect(within(colonne('doing')).getByText('Relire')).toBeTruthy();
    expect(screen.getByTestId('kanban-compteur-doing').textContent).toBe('1 / 1');
    expect(screen.getByTestId('kanban-compteur-doing').getAttribute('aria-label')).toBe('1 carte, limite de 1 atteinte');
    expect(screen.queryByTestId('kanban-alerte')).toBeNull();
    expect(within(colonne('done')).getByText('Aucune carte')).toBeTruthy();
    expect(screen.getByTestId('kanban-compteur-done').textContent).toBe('0');
  });

  it('déplace au clavier avec les flèches, annonce, rend le focus et alerte sur dépassement de limite', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} />);
    poignee('Écrire').focus();
    fireEvent.keyDown(poignee('Écrire'), { key: 'ArrowRight' });
    expect(onDeplacer).toHaveBeenCalledWith(TACHES[0], 'doing');
    expect(annonce()).toContain('Carte Écrire déplacée vers En cours');
    expect(annonce()).toContain('Limite dépassée (2 / 1)');
    expect(within(colonne('doing')).getByText('Écrire')).toBeTruthy();
    expect(screen.getByTestId('kanban-alerte').textContent).toBe('Limite dépassée');
    expect(screen.getByTestId('kanban-compteur-doing').textContent).toBe('2 / 1');
    expect(document.activeElement).toBe(poignee('Écrire'));
    fireEvent.keyDown(poignee('Écrire'), { key: 'ArrowLeft' });
    expect(within(colonne('todo')).getByText('Écrire')).toBeTruthy();
    expect(annonce()).toBe('Carte Écrire déplacée vers À faire');
  });

  it('ne bouge pas au bord du tableau et ignore les touches des éléments internes', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} />);
    fireEvent.keyDown(carte('Écrire'), { key: 'ArrowLeft' });
    expect(onDeplacer).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByText('Écrire'), { key: 'ArrowRight' });
    expect(onDeplacer).not.toHaveBeenCalled();
  });

  it('déplace avec le bouton « Déplacer vers… »', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} />);
    const groupe = screen.getByRole('group', { name: 'Déplacer Écrire' });
    fireEvent.click(within(groupe).getByRole('button', { name: /Déplacer vers/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Terminé' }));
    expect(onDeplacer).toHaveBeenCalledWith(TACHES[0], 'done');
    expect(annonce()).toBe('Carte Écrire déplacée vers Terminé');
    expect(within(colonne('done')).getByText('Écrire')).toBeTruthy();
  });

  it('refuse un déplacement : message affiché et annoncé, carte non déplacée', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} peutDeplacer={(_t, vers) => (vers === 'done' ? 'Il faut une relecture.' : null)} />);
    fireEvent.keyDown(poignee('Relire'), { key: 'ArrowRight' });
    expect(onDeplacer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Déplacement refusé : Il faut une relecture.');
    expect(annonce()).toContain('Il faut une relecture.');
    expect(within(colonne('doing')).getByText('Relire')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.keyDown(poignee('Relire'), { key: 'ArrowRight' });
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.keyDown(poignee('Relire'), { key: 'Escape' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('déplace à la souris par glisser-déposer, avec effet visuel pendant le glisser', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} />);
    const c = carte('Écrire');
    expect(c.getAttribute('draggable')).toBe('true');
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
    fireEvent.dragStart(c, { dataTransfer });
    expect(carte('Écrire').getAttribute('data-glisse')).toBe('true');
    expect(carte('Écrire').className).toContain('rotate-2');
    expect(carte('Écrire').className).toContain('shadow-pop');
    fireEvent.dragOver(colonne('done'), { dataTransfer });
    expect(colonne('done').getAttribute('data-survol')).toBe('true');
    fireEvent.drop(colonne('done'), { dataTransfer });
    expect(onDeplacer).toHaveBeenCalledWith(TACHES[0], 'done');
    expect(colonne('done').getAttribute('data-survol')).toBeNull();
    expect(within(colonne('done')).getByText('Écrire')).toBeTruthy();
  });

  it('un dépôt refusé ou dans la même colonne ne déplace rien ; la fin du glisser réinitialise', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} peutDeplacer={() => 'Non.'} />);
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
    fireEvent.dragStart(carte('Écrire'), { dataTransfer });
    fireEvent.drop(colonne('todo'), { dataTransfer });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.dragStart(carte('Écrire'), { dataTransfer });
    fireEvent.drop(colonne('done'), { dataTransfer });
    expect(onDeplacer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Non.');
    fireEvent.dragStart(carte('Écrire'), { dataTransfer });
    fireEvent.dragEnd(carte('Écrire'));
    expect(carte('Écrire').getAttribute('data-glisse')).toBeNull();
  });

  it('en mouvement réduit : pas d’inclinaison ni d’ombre pendant le glisser', () => {
    document.documentElement.dataset.animations = 'false';
    try {
      render(<Exemple />);
      fireEvent.dragStart(carte('Écrire'), { dataTransfer: { setData: vi.fn(), effectAllowed: '' } });
      expect(carte('Écrire').className).not.toContain('rotate-2');
      expect(carte('Écrire').className).not.toContain('shadow-pop');
    } finally {
      delete document.documentElement.dataset.animations;
    }
  });

  it('accepte un état vide personnalisé', () => {
    render(
      <Kanban
        libelle="Vide"
        colonnes={COLONNES}
        cartes={[] as Tache[]}
        colonneDe={(t) => t.col}
        cleCarte={(t) => t.id}
        libelleCarte={(t) => t.titre}
        rendreCarte={(t) => t.titre}
        onDeplacer={vi.fn()}
        vide={(c) => `Rien dans ${c.titre}`}
      />,
    );
    expect(screen.getByText('Rien dans En cours')).toBeTruthy();
  });
  it('glisser au clavier : Espace saisit, les flèches choisissent la colonne, Espace dépose (un seul déplacement)', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} />);
    poignee('Écrire').focus();
    fireEvent.keyDown(poignee('Écrire'), { key: ' ' });
    expect(poignee('Écrire').getAttribute('aria-pressed')).toBe('true');
    expect(annonce()).toContain('Carte Écrire saisie dans À faire');
    fireEvent.keyDown(poignee('Écrire'), { key: 'ArrowRight' });
    fireEvent.keyDown(poignee('Écrire'), { key: 'ArrowRight' });
    expect(annonce()).toBe('Colonne cible : Terminé');
    expect(colonne('done').dataset.survol).toBe('true');
    expect(onDeplacer).not.toHaveBeenCalled();
    fireEvent.keyDown(poignee('Écrire'), { key: ' ' });
    expect(onDeplacer).toHaveBeenCalledTimes(1);
    expect(onDeplacer).toHaveBeenCalledWith(TACHES[0], 'done');
    expect(within(colonne('done')).getByText('Écrire')).toBeTruthy();
    expect(poignee('Écrire').getAttribute('aria-pressed')).toBe('false');
  });

  it('glisser au clavier : Échap annule, reposer dans la même colonne ne déplace rien', () => {
    const onDeplacer = vi.fn();
    render(<Exemple onDeplacer={onDeplacer} />);
    fireEvent.keyDown(poignee('Écrire'), { key: 'Enter' });
    fireEvent.keyDown(poignee('Écrire'), { key: 'ArrowRight' });
    fireEvent.keyDown(poignee('Écrire'), { key: 'Escape' });
    expect(annonce()).toBe('Déplacement annulé : Écrire reste dans À faire');
    fireEvent.keyDown(poignee('Écrire'), { key: ' ' });
    fireEvent.keyDown(poignee('Écrire'), { key: ' ' });
    expect(annonce()).toBe('Carte Écrire reposée dans À faire');
    expect(onDeplacer).not.toHaveBeenCalled();
  });

  it('affiche un contenu d’en-tête par colonne et des cartes en surface plate', () => {
    render(
      <Kanban
        libelle="Totaux"
        colonnes={COLONNES}
        cartes={TACHES}
        colonneDe={(t) => t.col}
        cleCarte={(t) => t.id}
        libelleCarte={(t) => t.titre}
        rendreCarte={(t) => t.titre}
        onDeplacer={vi.fn()}
        enteteColonne={(c) => `Total ${c.id}`}
      />,
    );
    expect(screen.getByTestId('kanban-entete-doing').textContent).toBe('Total doing');
    expect(carte('Écrire').className).toContain('surface-plate');
  });

  it('cartesMax : rend les premières cartes, compteur complet, « Afficher les N autres », colonne d’arrivée dépliée', () => {
    const nombreuses: Tache[] = [
      ...Array.from({ length: 5 }, (_, i) => ({ id: `d${i}`, titre: `Fait ${i}`, col: 'done' })),
      { id: 't1', titre: 'Écrire', col: 'todo' },
    ];
    function Limite() {
      const [taches, setTaches] = useState(nombreuses);
      return (
        <Kanban
          libelle="Tâches"
          colonnes={COLONNES}
          cartes={taches}
          colonneDe={(t) => t.col}
          cleCarte={(t) => t.id}
          libelleCarte={(t) => t.titre}
          rendreCarte={(t) => <span>{t.titre}</span>}
          cartesMax={2}
          onDeplacer={(t, vers) => setTaches((l) => l.map((x) => (x.id === t.id ? { ...x, col: vers } : x)))}
        />
      );
    }
    render(<Limite />);
    const fait = screen.getByTestId('kanban-colonne-done');
    expect(within(fait).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByTestId('kanban-compteur-done').textContent).toBe('5');
    expect(screen.queryByTestId('kanban-afficher-todo')).toBeNull();
    fireEvent.click(screen.getByTestId('kanban-afficher-done'));
    expect(within(fait).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByTestId('kanban-afficher-done')).toBeNull();
    // Le bouton a disparu : le focus clavier est sur la poignée de la première carte dépliée (« Fait 2 »).
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Déplacer Fait 2 au clavier' }));
    // Déplacée dans une colonne déjà dépliée : visible.
    fireEvent.click(screen.getByTestId('kanban-deplacer-t1'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Terminé' }));
    expect(within(fait).getAllByRole('listitem')).toHaveLength(6);
  });
});
