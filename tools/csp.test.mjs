// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { appliquerCsp, construirePolitique } from './csp.mjs';

const html =
  '<!doctype html><html><head>\n<meta charset="UTF-8" />\n<script type="module">console.log(1)</script></head><body><script>var a=2</script></body></html>';
const sha = (t) => `'sha256-${createHash('sha256').update(t, 'utf8').digest('base64')}'`;

describe('csp', () => {
  it('autorise exactement les scripts du build et aucune connexion sortante par défaut (V1)', () => {
    const p = construirePolitique(html);
    expect(p).toContain(`script-src ${sha('console.log(1)')} ${sha('var a=2')}`);
    expect(p).toContain("connect-src 'none'");
    expect(p).toContain("default-src 'none'");
    expect(p).not.toContain('unsafe-eval');
  });

  it('prend les connexions autorisées de la variante', () => {
    expect(construirePolitique(html, { connect: ["'self'"] })).toContain("connect-src 'self'");
    expect(construirePolitique(html, { connect: ['https://*.supabase.co', 'wss://*.supabase.co'] })).toContain(
      'connect-src https://*.supabase.co wss://*.supabase.co',
    );
  });

  it('insère la balise juste après meta charset, une seule fois', () => {
    const { html: sortie } = appliquerCsp(html, {});
    expect(sortie.indexOf('Content-Security-Policy')).toBeGreaterThan(sortie.indexOf('charset'));
    expect(sortie.indexOf('Content-Security-Policy')).toBeLessThan(sortie.indexOf('<script'));
    expect(() => appliquerCsp(sortie, {})).toThrow(/déjà présente/);
  });
});

describe('CSP V3 : adresse Supabase exacte', () => {
  it('remplace le joker par le projet réel quand il est connu, le garde sinon', async () => {
    const { adresseSupabase, resserrerConnexions } = await import('./csp.mjs');
    const rien = () => '';
    expect(adresseSupabase({ VITE_SUPABASE_URL: 'https://abcd1234.supabase.co' }, rien)).toBe('abcd1234');
    expect(adresseSupabase({}, (f) => (f === '.env.local' ? 'VITE_SUPABASE_URL="https://xyz.supabase.co"\n' : ''))).toBe('xyz');
    expect(adresseSupabase({ VITE_SUPABASE_URL: 'https://<projet>.supabase.co' }, rien)).toBeNull();
    const joker = ['https://*.supabase.co', 'wss://*.supabase.co'];
    expect(resserrerConnexions(joker, 'xyz')).toEqual(['https://xyz.supabase.co', 'wss://xyz.supabase.co']);
    expect(resserrerConnexions(joker, null)).toEqual(joker);
  });
});
