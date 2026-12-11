import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { KpiCard } from './KpiCard';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete document.documentElement.dataset.animations;
});

it('affiche une valeur textuelle telle quelle, sans animation', () => {
  render(<KpiCard libelle="Statut" valeur="OK" />);
  expect(screen.getByText('OK')).toBeTruthy();
});

it("anime le compteur d'une valeur numérique jusqu'à la valeur exacte", () => {
  render(<KpiCard libelle="Tickets" valeur={120} />);
  expect(screen.getByText('0')).toBeTruthy();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByText('120')).toBeTruthy();
});

it('conserve les décimales de la valeur finale', () => {
  render(<KpiCard libelle="Moyenne" valeur={12.5} />);
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByText('12.5')).toBeTruthy();
});

it("n'anime pas en mouvement réduit", () => {
  document.documentElement.dataset.animations = 'false';
  render(<KpiCard libelle="Tickets" valeur={120} />);
  expect(screen.getByText('120')).toBeTruthy();
});

it('affiche une mini-courbe quand une série est fournie', () => {
  document.documentElement.dataset.animations = 'false';
  render(<KpiCard libelle="Tickets" valeur={5} serie={[1, 2, 4, 5]} />);
  expect(screen.getByRole('img', { name: 'Évolution de Tickets' })).toBeTruthy();
});

it("reste inchangée sans série (pas d'image) et conserve lien, complément et tendance", () => {
  document.documentElement.dataset.animations = 'false';
  render(<KpiCard libelle="Tickets" valeur={5} complement="/ 63" tendance={{ texte: '+2', ton: 'succes' }} href="#/tickets" />);
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByRole('link').getAttribute('href')).toBe('#/tickets');
  expect(screen.getByText('/ 63')).toBeTruthy();
  expect(screen.getByText('+2')).toBeTruthy();
});
