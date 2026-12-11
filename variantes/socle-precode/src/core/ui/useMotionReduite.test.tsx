import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMotionReduite } from './useMotionReduite';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.animations;
  vi.unstubAllGlobals();
});

it('combine les préférences personnelles et système et réagit à leurs changements', () => {
  let reduit = false;
  const changements = new EventTarget();
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return reduit;
    },
    addEventListener: changements.addEventListener.bind(changements),
    removeEventListener: changements.removeEventListener.bind(changements),
  }));
  const { result } = renderHook(useMotionReduite);
  expect(result.current).toBe(false);
  act(() => {
    document.documentElement.dataset.animations = 'false';
    window.dispatchEvent(new Event('socle:effets-theme'));
  });
  expect(result.current).toBe(true);
  act(() => {
    document.documentElement.dataset.animations = 'true';
    window.dispatchEvent(new Event('socle:effets-theme'));
  });
  expect(result.current).toBe(false);
  act(() => {
    reduit = true;
    changements.dispatchEvent(new Event('change'));
  });
  expect(result.current).toBe(true);
});
