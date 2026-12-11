import { cleanup, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useModal } from './useModal';

function Panneau({ fermer, nom }: { fermer: () => void; nom: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, true, fermer);
  return (
    <div ref={ref} tabIndex={-1} data-testid={nom}>
      <button data-autofocus="">{nom}</button>
    </div>
  );
}

afterEach(cleanup);
describe('useModal', () => {
  it('ne ferme que la modale supérieure sur Échap et restitue ensuite la modale parente', () => {
    const parent = vi.fn();
    const enfant = vi.fn();
    const { rerender } = render(
      <>
        <Panneau fermer={parent} nom="parent" />
        <Panneau fermer={enfant} nom="enfant" />
      </>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(enfant).toHaveBeenCalledOnce();
    expect(parent).not.toHaveBeenCalled();
    rerender(<Panneau fermer={parent} nom="parent" />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(parent).toHaveBeenCalledOnce();
  });
});
