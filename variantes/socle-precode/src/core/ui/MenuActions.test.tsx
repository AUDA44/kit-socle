import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuActions } from './MenuActions';

afterEach(cleanup);

function monter() {
  const modifier = vi.fn();
  const supprimer = vi.fn();
  render(
    <MenuActions
      actions={[
        { id: 'm', libelle: 'Modifier', icone: 'modifier', onSelect: modifier },
        { id: 'x', libelle: 'Exporter', onSelect: vi.fn(), desactive: true },
        { id: 's', libelle: 'Supprimer', icone: 'supprimer', danger: true, onSelect: supprimer },
      ]}
    />,
  );
  return { modifier, supprimer, bouton: screen.getByRole('button', { name: 'Actions' }) };
}

describe('MenuActions', () => {
  it('ouvre un menu accessible et focalise le premier élément', () => {
    const { bouton } = monter();
    expect(bouton.getAttribute('aria-haspopup')).toBe('menu');
    expect(bouton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(bouton);
    expect(bouton.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Modifier' }));
  });

  it('navigue aux flèches en sautant les éléments désactivés, Début/Fin', () => {
    const { bouton } = monter();
    fireEvent.click(bouton);
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Supprimer' }));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Modifier' }));
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Supprimer' }));
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Modifier' }));
  });

  it('Échap ferme et rend le focus au bouton', () => {
    const { bouton } = monter();
    fireEvent.click(bouton);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(bouton);
  });

  it('ArrowDown sur le bouton ouvre le menu ; choisir un élément exécute et ferme', () => {
    const { bouton, supprimer } = monter();
    bouton.focus();
    fireEvent.keyDown(bouton, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Supprimer' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Supprimer' }));
    expect(supprimer).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(bouton);
  });

  it('un clic en dehors ferme le menu', () => {
    const { bouton } = monter();
    fireEvent.click(bouton);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
