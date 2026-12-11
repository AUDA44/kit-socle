import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Drawer', () => {
  it('panneau de saisie : le focus va au premier champ (défaut)', () => {
    // jsdom ne calcule pas de mise en page : chaque élément est réputé visible.
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    render(
      <Drawer ouvert onFermer={() => {}} titre="Nouvelle fiche">
        <label>
          Nom <input />
        </label>
      </Drawer>,
    );
    expect(document.activeElement).not.toBe(screen.getByRole('dialog'));
    expect(document.activeElement?.tagName).toMatch(/INPUT|BUTTON/);
  });

  it('fiche en lecture : le focus va au panneau, qui garde un contour visible au clavier', () => {
    render(
      <Drawer ouvert onFermer={() => {}} titre="Fiche" focusInitial="panneau">
        <p>Lecture seule</p>
      </Drawer>,
    );
    const panneau = screen.getByRole('dialog');
    expect(document.activeElement).toBe(panneau);
    expect(panneau.className).toContain('focus-visible:outline-focus');
  });
});
