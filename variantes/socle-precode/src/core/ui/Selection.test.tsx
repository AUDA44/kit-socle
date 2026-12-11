import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Selection } from './Selection';

afterEach(cleanup);

const options = [
  { valeur: 'a', libelle: 'Alpha' },
  { valeur: 'b', libelle: 'Bravo' },
] as const;

describe('Selection', () => {
  it('relie libellé, aide et erreur au champ', () => {
    render(<Selection libelle="Lettre" options={options} valeur="" onChange={vi.fn()} aide="Choisir" erreur="Obligatoire" />);
    const s = screen.getByLabelText('Lettre');
    expect(s.getAttribute('aria-invalid')).toBe('true');
    const decrit = (s.getAttribute('aria-describedby') ?? '').split(' ');
    expect(decrit).toHaveLength(2);
    expect(document.getElementById(decrit[0] ?? '')?.textContent).toBe('Obligatoire');
    expect(document.getElementById(decrit[1] ?? '')?.textContent).toBe('Choisir');
  });

  it('propose une option vide facultative et notifie le choix', () => {
    const changer = vi.fn();
    render(<Selection libelle="Lettre" options={options} valeur="" onChange={changer} optionVide="Aucune" />);
    expect(screen.getByRole('option', { name: 'Aucune' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Lettre' }), { target: { value: 'b' } });
    expect(changer).toHaveBeenCalledWith('b');
  });

  it('sans optionVide, aucune option vide', () => {
    render(<Selection libelle="Lettre" options={options} valeur="a" onChange={vi.fn()} />);
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });
});
