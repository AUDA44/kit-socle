import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Avatar } from './Avatar';

afterEach(cleanup);

it('utilise le texte sur accent pour un avatar sur accent, sans changer les palettes d’avatars habituelles', () => {
  const { rerender } = render(<Avatar nom="Admin Démo" couleur="bg-accent" />);
  expect(screen.getByRole('img').className).toContain('text-accent-ink');
  expect(screen.getByRole('img').className).not.toContain('text-av-ink');
  rerender(<Avatar nom="Admin Démo" />);
  expect(screen.getByRole('img').className).toContain('text-av-ink');
});
