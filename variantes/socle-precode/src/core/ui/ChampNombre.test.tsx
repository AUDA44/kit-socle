import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChampNombre } from './ChampNombre';

afterEach(cleanup);

function Test() {
  const [v, setV] = useState<number | null>(5);
  return (
    <>
      <ChampNombre libelle="Quantité" valeur={v} onChange={setV} min={1} max={10} aide="Entre 1 et 10" />
      <output data-testid="sortie">{String(v)}</output>
    </>
  );
}

describe('ChampNombre', () => {
  it('valide min et max au fil de la saisie', () => {
    render(<Test />);
    const champ = screen.getByLabelText('Quantité');
    expect(champ.getAttribute('aria-invalid')).toBeNull();
    fireEvent.change(champ, { target: { value: '0' } });
    expect(champ.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/supérieure ou égale à 1/)).toBeTruthy();
    expect(champ.getAttribute('aria-describedby')).toContain(screen.getByText(/supérieure ou égale à 1/).id);
    fireEvent.change(champ, { target: { value: '11' } });
    expect(screen.getByText(/inférieure ou égale à 10/)).toBeTruthy();
    fireEvent.change(champ, { target: { value: '7' } });
    expect(champ.getAttribute('aria-invalid')).toBeNull();
    expect(screen.getByTestId('sortie').textContent).toBe('7');
  });

  it('champ vide : valeur null, sans erreur ; champ texte au clavier décimal', () => {
    render(<Test />);
    const champ = screen.getByLabelText('Quantité') as HTMLInputElement;
    fireEvent.change(champ, { target: { value: '' } });
    expect(screen.getByTestId('sortie').textContent).toBe('null');
    expect(champ.getAttribute('aria-invalid')).toBeNull();
    expect(champ.type).toBe('text');
    expect(champ.inputMode).toBe('decimal');
  });

  it('affiche la virgule décimale et accepte la virgule, le point et les espaces', () => {
    function Decimal() {
      const [v, setV] = useState<number | null>(642.86);
      return (
        <>
          <ChampNombre libelle="TJM" valeur={v} onChange={setV} min={0.01} pas={0.5} />
          <output data-testid="sortie">{String(v)}</output>
        </>
      );
    }
    render(<Decimal />);
    const champ = screen.getByLabelText('TJM') as HTMLInputElement;
    expect(champ.value).toBe('642,86');
    fireEvent.change(champ, { target: { value: '1 250,5' } });
    expect(screen.getByTestId('sortie').textContent).toBe('1250.5');
    fireEvent.change(champ, { target: { value: '12.5' } });
    expect(screen.getByTestId('sortie').textContent).toBe('12.5');
    fireEvent.change(champ, { target: { value: '12,5x' } });
    expect(screen.getByTestId('sortie').textContent).toBe('null');
    expect(screen.getByText('Saisissez un nombre valide.')).toBeTruthy();
  });

  it('flèches haut et bas : un pas de plus ou de moins, dans la plage', () => {
    render(<Test />);
    const champ = screen.getByLabelText('Quantité') as HTMLInputElement;
    fireEvent.keyDown(champ, { key: 'ArrowUp' });
    expect(screen.getByTestId('sortie').textContent).toBe('6');
    fireEvent.change(champ, { target: { value: '10' } });
    fireEvent.keyDown(champ, { key: 'ArrowUp' });
    expect(screen.getByTestId('sortie').textContent).toBe('10');
    fireEvent.keyDown(champ, { key: 'ArrowDown' });
    expect(champ.value).toBe('9');
  });

  it('une erreur externe prévaut', () => {
    render(<ChampNombre libelle="N" valeur={5} onChange={() => undefined} erreur="Refusé" />);
    expect(screen.getByText('Refusé')).toBeTruthy();
  });
});
