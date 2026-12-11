import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete document.documentElement.dataset.animations;
});

describe('Button', () => {
  it('reste un bouton standard sans nouvelles props', () => {
    const clic = vi.fn();
    render(<Button onClick={clic}>Valider</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(clic).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button').getAttribute('type')).toBe('button');
    expect(screen.getByRole('button').hasAttribute('aria-busy')).toBe(false);
  });

  it('chargement : spinner, aria-busy et désactivé', () => {
    const clic = vi.fn();
    render(
      <Button chargement onClick={clic}>
        Envoi
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Envoi' }) as HTMLButtonElement;
    expect(b.getAttribute('aria-busy')).toBe('true');
    expect(b.disabled).toBe(true);
    expect(screen.getByTestId('bouton-spinner')).toBeTruthy();
    fireEvent.click(b);
    expect(clic).not.toHaveBeenCalled();
  });

  it('succès : coche brève puis retour à l’état normal', () => {
    vi.useFakeTimers();
    render(<Button succes>Enregistrer</Button>);
    expect(screen.getByTestId('bouton-coche')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByTestId('bouton-coche')).toBeNull();
  });

  it('succès ignoré en mouvement réduit', () => {
    document.documentElement.dataset.animations = 'false';
    render(<Button succes>Enregistrer</Button>);
    expect(screen.queryByTestId('bouton-coche')).toBeNull();
  });
});
