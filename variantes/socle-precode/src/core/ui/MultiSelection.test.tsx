import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MultiSelection } from './MultiSelection';

afterEach(cleanup);

const options = [
  { valeur: 'a', libelle: 'Alpha' },
  { valeur: 'b', libelle: 'Bravo' },
  { valeur: 'c', libelle: 'Charlie' },
];

function Test({ initial = [] as string[], erreur }: { initial?: string[]; erreur?: string }) {
  const [v, setV] = useState(initial);
  return <MultiSelection libelle="Lettres" options={options} valeur={v} onChange={setV} aide="Plusieurs" erreur={erreur} />;
}

describe('MultiSelection', () => {
  it('coche/décoche les options et affiche les puces', () => {
    render(<Test />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bravo' }));
    expect(screen.getByRole('button', { name: 'Retirer Bravo' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bravo' }));
    expect(screen.queryByRole('button', { name: 'Retirer Bravo' })).toBeNull();
  });

  it('filtre la liste', () => {
    render(<Test />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Filtrer les options' }), { target: { value: 'cha' } });
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'zzz' } });
    expect(screen.getByText('Aucun résultat.')).toBeTruthy();
  });

  it('retire une puce au clavier (Suppr. sur la puce, Retour arrière dans le filtre)', () => {
    render(<Test initial={['a', 'b']} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Retirer Alpha' }), { key: 'Delete' });
    expect(screen.queryByRole('button', { name: 'Retirer Alpha' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Backspace' });
    expect(screen.queryByRole('button', { name: /Retirer/ })).toBeNull();
  });

  it('expose groupe nommé, aide et erreur', () => {
    render(<Test erreur="Trop peu" />);
    const g = screen.getByRole('group', { name: 'Lettres' });
    expect(g.getAttribute('aria-describedby')?.split(' ')).toHaveLength(2);
    expect(screen.getByRole('textbox').getAttribute('aria-invalid')).toBe('true');
  });

  it('notifie la nouvelle valeur', () => {
    const changer = vi.fn();
    render(<MultiSelection libelle="L" options={options} valeur={['a']} onChange={changer} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Charlie' }));
    expect(changer).toHaveBeenCalledWith(['a', 'c']);
  });
});
