import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Curseur } from './Curseur';

afterEach(cleanup);

describe('Curseur', () => {
  it('relie le libellé, expose min/max/pas et affiche la valeur', () => {
    render(<Curseur libelle="Avancement" valeur={40} onChange={vi.fn()} min={10} max={90} pas={5} unite="%" />);
    const c = screen.getByRole('slider', { name: 'Avancement' }) as HTMLInputElement;
    expect([c.min, c.max, c.step, c.value]).toEqual(['10', '90', '5', '40']);
    expect(c.getAttribute('aria-valuetext')).toBe('40 %');
    expect(screen.getByTestId('curseur-valeur').textContent).toBe('40 %');
  });

  it('notifie une valeur numérique', () => {
    const changer = vi.fn();
    render(<Curseur libelle="Avancement" valeur={40} onChange={changer} />);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '55' } });
    expect(changer).toHaveBeenCalledWith(55);
  });
});
