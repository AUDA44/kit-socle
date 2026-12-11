import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RepereJalon } from './RepereJalon';

afterEach(cleanup);

describe('RepereJalon', () => {
  it.each([
    ['attendu', 'Jalon attendu', 'var(--st-jalon)'],
    ['franchi', 'Jalon franchi', 'var(--st-termine)'],
    ['depasse', 'Jalon dépassé', 'var(--st-retard)'],
  ] as const)('associe %s à une couleur sémantique et un libellé accessible', (etat, libelle, couleur) => {
    render(<RepereJalon etat={etat} />);
    const repere = screen.getByRole('img', { name: libelle });
    expect(repere.style.color).toBe(couleur);
    expect(repere.querySelector('svg')).not.toBeNull();
  });
});
