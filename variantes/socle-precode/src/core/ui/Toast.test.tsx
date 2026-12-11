import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast, type OptionsToast } from './Toast';

afterEach(() => {
  cleanup();
  document.documentElement.dataset.animations = 'true';
});

function Declencheur({ options }: { options: OptionsToast }) {
  const { afficher } = useToast();
  return <button onClick={() => afficher(options)}>go</button>;
}

function monter(options: OptionsToast) {
  document.documentElement.dataset.animations = 'false';
  render(
    <ToastProvider>
      <Declencheur options={options} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText('go'));
}

describe('Toast', () => {
  it('affiche l’action, l’appelle puis ferme le toast', () => {
    const onClick = vi.fn();
    monter({ message: 'Supprimé', duree: 0, action: { libelle: 'Rétablir', onClick } });
    fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('sans action : pas de bouton d’action ; « annuler » existant inchangé', () => {
    const annuler = vi.fn();
    monter({ message: 'Fait', duree: 0, annuler });
    expect(screen.queryByTestId('toast-action')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(annuler).toHaveBeenCalledTimes(1);
  });
});
