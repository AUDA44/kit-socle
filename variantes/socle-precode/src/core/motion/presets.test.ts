// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PRESETS_MOUVEMENT, PRESETS_REDUITS, useTransitionsMouvement } from './presets';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.animations;
});

describe('préréglages de mouvement', () => {
  it('les préréglages normaux déplacent et durent', () => {
    expect(PRESETS_MOUVEMENT.entree.initial).toMatchObject({ opacity: 0, y: 8 });
    expect(PRESETS_MOUVEMENT.page.exit).toMatchObject({ opacity: 0 });
    expect(PRESETS_MOUVEMENT.cascade.conteneur['visible']).toMatchObject({ transition: { staggerChildren: 0.04 } });
    expect(PRESETS_MOUVEMENT.reduit).toBe(false);
  });

  it('les préréglages réduits ne comportent ni déplacement ni durée', () => {
    const texte = JSON.stringify(PRESETS_REDUITS);
    expect(texte).not.toContain('"y"');
    expect(texte).not.toContain('"x"');
    expect(texte).not.toContain('"scale"');
    expect(PRESETS_REDUITS.entree.animate).toMatchObject({ transition: { duration: 0 } });
    expect(PRESETS_REDUITS.cascade.conteneur['visible']).toMatchObject({ transition: { staggerChildren: 0, delayChildren: 0 } });
    expect(PRESETS_REDUITS.ressort).toEqual({ duration: 0 });
    expect(PRESETS_REDUITS.reduit).toBe(true);
  });

  it('le hook suit la préférence de mouvement', () => {
    const { result } = renderHook(useTransitionsMouvement);
    expect(result.current).toBe(PRESETS_MOUVEMENT);
    act(() => {
      document.documentElement.dataset.animations = 'false';
      window.dispatchEvent(new Event('socle:effets-theme'));
    });
    expect(result.current).toBe(PRESETS_REDUITS);
  });
});
