import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ajuster, contraste, entreeRegistre, genererCss, palette, texteSur } from './theme-couleurs.mjs';

const GLASSY = readFileSync('src/styles/themes/glassy.css', 'utf8');
const ORANGE = ['#ff7900', '#4bb4e6', '#50be87', '#a885d8'];

describe('thème aux couleurs d’une marque', () => {
  it('calcule le contraste WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contraste('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('fonce ou éclaircit jusqu’au contraste visé, sans toucher une couleur déjà lisible', () => {
    const fonce = ajuster('#ff7900', ['#ffffff', '#edeff7'], 4.5);
    expect(contraste(fonce, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contraste(fonce, '#edeff7')).toBeGreaterThanOrEqual(4.5);
    expect(ajuster('#ff7900', ['#0a0e1f'], 4.5)).toBe('#ff7900');
    expect(contraste(ajuster('#1a237e', ['#0a0e1f'], 4.5), '#0a0e1f')).toBeGreaterThanOrEqual(4.5);
    expect(texteSur('#ffd400')).toBe('#141833');
  });

  it('garde la couleur d’origine sur le logo et la progression, la rend lisible ailleurs', () => {
    const p = palette(ORANGE);
    expect(p.clair['--logo-bg']).toBe('#ff7900');
    expect(p.clair['--progress']).toBe('#ff7900');
    expect(contraste(p.clair['--accent'], '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contraste(p.clair['--on-accent'], p.clair['--accent'])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(p.sombre['--on-accent'], p.sombre['--accent'])).toBeGreaterThanOrEqual(4.5);
    for (const i of [1, 2, 3, 4]) expect(contraste(p.clair[`--chart-${i}`], '#edeff7')).toBeGreaterThanOrEqual(3);
    expect(palette(['#ff7900']).clair['--chart-2']).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('produit le CSS des deux modes, sans reste de Glassy', () => {
    const css = genererCss(GLASSY, 'orange-business', 'Orange Business', ORANGE);
    expect(css).toContain("[data-theme='orange-business'] {");
    expect(css).toContain("[data-theme='orange-business'][data-mode='sombre'] {");
    expect(css).not.toContain("'glassy'");
    expect(css).toContain(`--logo-bg: #ff7900;`);
    expect(css).toMatch(/--halo-2: rgba\(75, 180, 230, 0\.28\);/);
    const variables = (t) => [...t.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]).sort();
    expect(variables(css)).toEqual(variables(GLASSY));
  });

  it('inscrit le thème au registre', () => {
    const entree = entreeRegistre('orange-business', 'Orange Business', ORANGE);
    expect(entree).toContain("id: 'orange-business'");
    expect(entree).toContain("pastilles: ['#FF7900', '#4BB4E6', '#50BE87']");
    expect(entree).toContain('halos: true');
  });
});
