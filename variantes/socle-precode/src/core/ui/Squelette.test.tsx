import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Squelette } from './Squelette';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.animations;
});

describe('Squelette', () => {
  it('annonce un chargement en cours', () => {
    render(<Squelette libelle="Chargement des tickets" />);
    const s = screen.getByRole('status', { name: 'Chargement des tickets' });
    expect(s.getAttribute('aria-busy')).toBe('true');
  });

  it('génère les lignes et le tableau demandés', () => {
    const { container, rerender } = render(<Squelette lignes={4} />);
    expect(container.querySelectorAll('[data-variante="lignes"] > div > div')).toHaveLength(4);
    rerender(<Squelette variante="tableau" lignes={2} colonnes={3} />);
    expect(container.querySelectorAll('[data-variante="tableau"] > div > div')).toHaveLength(3);
    expect(container.querySelectorAll('[data-variante="tableau"] > div > div > div')).toHaveLength(9);
    rerender(<Squelette variante="carte" />);
    expect(screen.getByTestId('squelette').getAttribute('data-variante')).toBe('carte');
  });

  it('animation active, coupée en mouvement réduit', () => {
    const { container, rerender } = render(<Squelette />);
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
    document.documentElement.dataset.animations = 'false';
    rerender(<Squelette lignes={2} />);
    expect(container.querySelector('.animate-pulse')).toBeNull();
  });
});
