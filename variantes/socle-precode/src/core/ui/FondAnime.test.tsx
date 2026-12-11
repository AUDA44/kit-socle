import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FondAnime } from './FondAnime';

let attente: Map<number, FrameRequestCallback>;
let compteur: number;
let ctx: Record<string, ReturnType<typeof vi.fn>>;

function definirVisibilite(etat: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => etat });
  document.dispatchEvent(new Event('visibilitychange'));
}
/** Déclenche toutes les images en attente à l'instant t. */
function image(t: number) {
  const courantes = [...attente.entries()];
  attente.clear();
  act(() => courantes.forEach(([, cb]) => cb(t)));
}

beforeEach(() => {
  attente = new Map();
  compteur = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    attente.set(++compteur, cb);
    return compteur;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => attente.delete(id));
  ctx = Object.fromEntries(
    ['clearRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill', 'setTransform'].map((n) => [n, vi.fn()]),
  ) as typeof ctx;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.animations;
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('FondAnime', () => {
  it('est décoratif, derrière le contenu et sans interaction', () => {
    const { container } = render(<FondAnime variante="aurore" />);
    const fond = container.firstElementChild as HTMLElement;
    expect(fond.getAttribute('aria-hidden')).toBe('true');
    expect(fond.className).toContain('pointer-events-none');
    expect(fond.className).toContain('absolute');
    expect(fond.dataset['etat']).toBe('anime');
  });

  it('ne rend rien quand actif est faux', () => {
    const { container } = render(<FondAnime actif={false} />);
    expect(container.firstChild).toBeNull();
    expect(attente.size).toBe(0);
  });

  it.each(['constellation', 'grille'] as const)('%s : image fixe en mouvement réduit, aucune boucle', (variante) => {
    document.documentElement.dataset.animations = 'false';
    const { container } = render(<FondAnime variante={variante} />);
    expect((container.firstElementChild as HTMLElement).dataset['etat']).toBe('fixe');
    expect(attente.size).toBe(0);
    if (variante === 'constellation') expect(ctx['clearRect']).toHaveBeenCalled();
    else expect(container.querySelectorAll('path').length).toBeGreaterThan(10);
  });

  it('aurore : état « fixe » en mouvement réduit et « pause » onglet masqué', () => {
    document.documentElement.dataset.animations = 'false';
    const { container, unmount } = render(<FondAnime variante="aurore" />);
    expect((container.firstElementChild as HTMLElement).dataset['etat']).toBe('fixe');
    unmount();
    delete document.documentElement.dataset.animations;
    const r = render(<FondAnime variante="aurore" />);
    act(() => definirVisibilite('hidden'));
    expect((r.container.firstElementChild as HTMLElement).dataset['etat']).toBe('pause');
  });

  it.each(['constellation', 'grille'] as const)('%s : se met en pause onglet masqué et reprend au retour', (variante) => {
    const { container } = render(<FondAnime variante={variante} />);
    const fond = container.firstElementChild as HTMLElement;
    expect(attente.size).toBe(1);
    act(() => definirVisibilite('hidden'));
    expect(fond.dataset['etat']).toBe('pause');
    expect(attente.size).toBe(0);
    act(() => definirVisibilite('visible'));
    expect(fond.dataset['etat']).toBe('anime');
    expect(attente.size).toBe(1);
  });

  it('plafonne la cadence à 30 images par seconde', () => {
    render(<FondAnime variante="constellation" />);
    const base = ctx['clearRect']?.mock.calls.length ?? 0; // dessin initial
    let t = 0;
    image(t); // première image : amorçage
    for (let k = 0; k < 60; k++) {
      t += 1000 / 60;
      image(t);
    }
    const dessinees = (ctx['clearRect']?.mock.calls.length ?? 0) - base;
    expect(dessinees).toBeGreaterThan(20);
    expect(dessinees).toBeLessThanOrEqual(31);
  });

  it('nettoie tout au démontage : aucune image en attente, aucun minuteur, écouteurs retirés', () => {
    vi.useFakeTimers();
    const retrait = vi.spyOn(document, 'removeEventListener');
    for (const variante of ['aurore', 'constellation', 'grille'] as const) {
      const { unmount } = render(<FondAnime variante={variante} />);
      unmount();
      expect(attente.size).toBe(0);
    }
    expect(vi.getTimerCount()).toBe(0);
    expect(retrait.mock.calls.some(([type]) => type === 'visibilitychange')).toBe(true);
    vi.useRealTimers();
  });
});
