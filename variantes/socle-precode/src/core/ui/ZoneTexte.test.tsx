import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ZoneTexte } from './ZoneTexte';

afterEach(cleanup);

describe('ZoneTexte', () => {
  it('libellé relié, erreur annoncée (aria-invalid, aria-describedby), aide', () => {
    render(<ZoneTexte libelle="Commentaire" erreur="Le commentaire est obligatoire." aide="Visible par l’auteur." defaultValue="" />);
    const zone = screen.getByLabelText('Commentaire');
    expect(zone.tagName).toBe('TEXTAREA');
    expect(zone.getAttribute('aria-invalid')).toBe('true');
    const decrit = zone.getAttribute('aria-describedby') ?? '';
    expect(decrit.split(' ')).toHaveLength(2);
    expect(screen.getByText('Le commentaire est obligatoire.').id).toBe(decrit.split(' ')[0]);
  });

  it('sans erreur : pas d’aria-invalid, 4 lignes par défaut', () => {
    render(<ZoneTexte libelle="Note" />);
    const zone = screen.getByLabelText('Note');
    expect(zone.hasAttribute('aria-invalid')).toBe(false);
    expect(zone.getAttribute('rows')).toBe('4');
  });
});
