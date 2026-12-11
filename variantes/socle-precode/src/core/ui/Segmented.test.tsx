import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Segmented } from './Segmented';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.animations;
});

const options = [
  { valeur: 'gantt', libelle: 'Gantt' },
  { valeur: 'kanban', libelle: 'Kanban' },
] as const;

describe('Segmented glissant', () => {
  it('conserve les flèches, le focus et le groupe radio', () => {
    const changer = vi.fn();
    const { rerender } = render(<Segmented glissant options={options} valeur="gantt" onChange={changer} libelle="Vue" />);
    const gantt = screen.getByRole('radio', { name: 'Gantt' });
    expect(gantt.getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(gantt, { key: 'ArrowRight' });
    expect(changer).toHaveBeenCalledWith('kanban');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Kanban' }));
    rerender(<Segmented glissant options={options} valeur="kanban" onChange={changer} libelle="Vue" />);
    expect(screen.getByTestId('pastille-segment').closest('button')?.textContent).toBe('Kanban');
  });

  it('remplace immédiatement la pastille animée par un fond fixe si les animations sont désactivées', () => {
    document.documentElement.dataset.animations = 'false';
    render(<Segmented glissant options={options} valeur="gantt" onChange={vi.fn()} libelle="Vue" />);
    expect(screen.queryByTestId('pastille-segment')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Gantt' }).className).toContain('surface-opaque');
  });
});
