// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { appliquerFavicon, couleurSure, initialeApplication, svgFavicon } from './favicon';

describe('icône d’onglet', () => {
  afterEach(() => {
    document.head.querySelectorAll('link[rel="icon"]').forEach((l) => l.remove());
    document.documentElement.style.removeProperty('--logo-bg');
  });

  it('prend l’initiale du nom de l’application', () => {
    expect(initialeApplication('Planning Atelier')).toBe('P');
    expect(initialeApplication('  émargement')).toBe('É');
    expect(initialeApplication('42 lots')).toBe('4');
    expect(initialeApplication('')).toBe('A');
  });

  it('n’accepte que des couleurs sûres', () => {
    expect(couleurSure('#FF7900')).toBe('#FF7900');
    expect(couleurSure(' rgb(10, 20, 30) ')).toBe('rgb(10, 20, 30)');
    expect(couleurSure('red"/><script>')).toBeNull();
    expect(couleurSure('')).toBeNull();
  });

  it('produit un SVG en data-URL avec l’initiale et les couleurs', () => {
    const url = svgFavicon('Pipeline', '#ff7900', '#141833');
    expect(url.startsWith('data:image/svg+xml,')).toBe(true);
    const svg = decodeURIComponent(url.slice('data:image/svg+xml,'.length));
    expect(svg).toContain('fill="#ff7900"');
    expect(svg).toContain('>P</text>');
    expect(decodeURIComponent(svgFavicon('X', 'url(javascript:1)', '#fff'))).toContain('fill="#4f46e5"');
  });

  it('crée puis met à jour un seul lien d’icône, aux couleurs du thème', () => {
    document.documentElement.style.setProperty('--logo-bg', '#ff7900');
    appliquerFavicon('Planning Atelier');
    appliquerFavicon('Planning Atelier');
    const liens = document.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"]');
    expect(liens).toHaveLength(1);
    expect(decodeURIComponent(liens[0]?.href ?? '')).toContain('#ff7900');
  });
});
