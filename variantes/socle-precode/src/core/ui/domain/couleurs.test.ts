import { describe, expect, it } from 'vitest';
import { contraste, couleurLisible, melangerCouleurs, texteContraste } from './couleurs';

describe('couleurs accessibles', () => {
  it('calcule les contrastes de référence', () => {
    expect(contraste('#000000', '#ffffff')).toBe(21);
    expect(contraste('#123456', '#123456')).toBe(1);
  });
  it('choisit un texte lisible sur les couleurs du menu et de l’accent', () => {
    for (const couleur of ['#ffffff', '#000000', '#4f46e5', '#fef08a', '#12152a', '#777777']) {
      expect(contraste(couleur, texteContraste(couleur))).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('dérive des textes lisibles dans les deux thèmes, même depuis un accent blanc ou noir', () => {
    for (const couleur of ['#ffffff', '#000000', '#777777', '#4f46e5', '#fef08a']) {
      for (const fond of ['#eef0f6', '#242840']) expect(contraste(couleurLisible(couleur, fond), fond)).toBeGreaterThanOrEqual(4.5);
    }
    expect(melangerCouleurs('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(melangerCouleurs('#123456', '#ffffff', 0)).toBe('#123456');
  });
});
