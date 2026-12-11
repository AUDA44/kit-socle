import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BandeauMaquette } from './BandeauMaquette';

describe('<BandeauMaquette>', () => {
  it('rappelle que l’application est une maquette', () => {
    render(<BandeauMaquette />);
    expect(screen.getByTestId('bandeau-maquette').textContent).toMatch(/Maquette.*règles métier ne sont pas encore codées/);
  });
});
