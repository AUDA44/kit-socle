import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Meteo, ordreMeteo } from './Meteo';

afterEach(cleanup);

describe('Meteo', () => {
  it('affiche icône et libellé, jamais la couleur seule', () => {
    render(<Meteo niveau="rouge" motif="dérive +12 %" data-testid="m" />);
    const m = screen.getByTestId('m');
    expect(m.dataset.meteo).toBe('rouge');
    expect(m.textContent).toContain('En dérive');
    expect(m.textContent).toContain('dérive +12 %');
    expect(m.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
  it('mode icône : libellé pour les lecteurs d’écran et info-bulle ; libellés propres à l’application', () => {
    render(<Meteo niveau="orange" affichage="icone" libelles={{ orange: 'Vigilance' }} data-testid="m" />);
    const m = screen.getByTestId('m');
    expect(m.getAttribute('title')).toBe('Vigilance');
    expect(m.querySelector('.sr-only')?.textContent).toBe('Vigilance');
  });
  it('ordre de tri : rouge, orange, vert, non démarré', () => {
    expect((['vert', 'aucun', 'rouge', 'orange'] as const).slice().sort((a, b) => ordreMeteo(a) - ordreMeteo(b))).toEqual([
      'rouge',
      'orange',
      'vert',
      'aucun',
    ]);
  });
});
