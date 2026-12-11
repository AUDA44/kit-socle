import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Interrupteur } from './Interrupteur';

afterEach(cleanup);

describe('Interrupteur', () => {
  it('expose role switch et aria-checked', () => {
    render(<Interrupteur libelle="Notifications" actif onChange={vi.fn()} aide="Par e-mail" />);
    const s = screen.getByRole('switch', { name: 'Notifications' });
    expect(s.getAttribute('aria-checked')).toBe('true');
    expect(document.getElementById(s.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Par e-mail');
  });

  it('un clic sur le libellé bascule', () => {
    const changer = vi.fn();
    render(<Interrupteur libelle="Notifications" actif={false} onChange={changer} />);
    fireEvent.click(screen.getByText('Notifications'));
    expect(changer).toHaveBeenCalledWith(true);
  });

  it('désactivé : pas de bascule', () => {
    const changer = vi.fn();
    render(<Interrupteur libelle="X" actif={false} onChange={changer} disabled />);
    fireEvent.click(screen.getByRole('switch'));
    expect(changer).not.toHaveBeenCalled();
  });
});
