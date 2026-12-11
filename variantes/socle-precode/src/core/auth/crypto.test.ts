import { pbkdf2Sync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { utilisateursDemo, LOGIN_ADMIN_DEMO, MOT_DE_PASSE_ADMIN_DEMO, MOT_DE_PASSE_DEMO } from '@/demo/comptes';
import {
  depuisBase64,
  egaliteTempsConstant,
  EMPREINTE_LEURRE,
  genererMotDePasseTemporaire,
  hacherMotDePasse,
  ITERATIONS_PBKDF2,
  OCTETS_HASH,
  OCTETS_SEL,
  verifierMotDePasse,
  versBase64,
} from './crypto';

const RAPIDE = { iterations: 1000 };

describe('hachage PBKDF2', () => {
  it('produit une empreinte base64 (sel 16 octets, clé 32 octets) vérifiable', async () => {
    const e = await hacherMotDePasse('Secret2026', RAPIDE);
    expect(e.iterations).toBe(1000);
    expect(depuisBase64(e.sel)).toHaveLength(OCTETS_SEL);
    expect(depuisBase64(e.hash)).toHaveLength(OCTETS_HASH);
    expect(await verifierMotDePasse('Secret2026', e)).toBe(true);
    expect(await verifierMotDePasse('secret2026', e)).toBe(false);
    expect(await verifierMotDePasse('', e)).toBe(false);
  });

  it('600 000 itérations par défaut', async () => {
    expect(ITERATIONS_PBKDF2).toBe(600_000);
    expect(EMPREINTE_LEURRE.iterations).toBe(ITERATIONS_PBKDF2);
  });

  it('un sel neuf à chaque empreinte', async () => {
    const a = await hacherMotDePasse('Secret2026', RAPIDE);
    const b = await hacherMotDePasse('Secret2026', RAPIDE);
    expect(a.sel).not.toBe(b.sel);
    expect(a.hash).not.toBe(b.hash);
  });

  it('identique à PBKDF2-SHA256 de Node (interopérabilité)', async () => {
    const sel = new Uint8Array(OCTETS_SEL).map((_, i) => i * 7);
    const e = await hacherMotDePasse('éàç Ünïcode 9', { iterations: 2000, sel });
    const attendu = pbkdf2Sync('éàç Ünïcode 9', Buffer.from(sel), 2000, OCTETS_HASH, 'sha256').toString('base64');
    expect(e.hash).toBe(attendu);
    expect(e.sel).toBe(Buffer.from(sel).toString('base64'));
  });

  it('refuse une empreinte mal formée sans lever d’erreur', async () => {
    const e = await hacherMotDePasse('Secret2026', RAPIDE);
    expect(await verifierMotDePasse('Secret2026', { ...e, sel: '%%%' })).toBe(false);
    expect(await verifierMotDePasse('Secret2026', { ...e, hash: 'pas du base64 !' })).toBe(false);
    expect(await verifierMotDePasse('Secret2026', { ...e, iterations: 0 })).toBe(false);
    expect(await verifierMotDePasse('Secret2026', { ...e, iterations: 1.5 })).toBe(false);
    expect(await verifierMotDePasse('Secret2026', { ...e, hash: versBase64(new Uint8Array(4)) })).toBe(false);
  });

  it('les comptes de démonstration utilisent leurs mots de passe dédiés et sont hachés à 600 000 itérations', async () => {
    const comptes = utilisateursDemo();
    const admin = comptes.find((compte) => compte.login === LOGIN_ADMIN_DEMO);
    const lecteur = comptes.find((compte) => compte.login === 'lecteur.demo');
    expect(admin?.iterations).toBe(ITERATIONS_PBKDF2);
    expect(await verifierMotDePasse(MOT_DE_PASSE_ADMIN_DEMO, admin!)).toBe(true);
    expect(await verifierMotDePasse(MOT_DE_PASSE_DEMO, admin!)).toBe(false);
    expect(await verifierMotDePasse(MOT_DE_PASSE_DEMO, lecteur!)).toBe(true);
  }, 20_000);
});

describe('egaliteTempsConstant', () => {
  it('compare contenu et longueur', () => {
    expect(egaliteTempsConstant(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(egaliteTempsConstant(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(egaliteTempsConstant(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2]))).toBe(false);
    expect(egaliteTempsConstant(new Uint8Array([]), new Uint8Array([]))).toBe(true);
  });
});

describe('base64', () => {
  it('aller-retour sur tous les octets', () => {
    const octets = new Uint8Array(256).map((_, i) => i);
    expect(depuisBase64(versBase64(octets))).toEqual(octets);
  });
});

describe('genererMotDePasseTemporaire', () => {
  it('trois groupes majuscule-minuscule-chiffre, sans caractère ambigu', () => {
    for (let i = 0; i < 200; i++) {
      const mdp = genererMotDePasseTemporaire();
      expect(mdp).toMatch(/^([A-HJ-NP-Z][a-km-np-z][2-9]-){2}[A-HJ-NP-Z][a-km-np-z][2-9]$/);
    }
  });

  it('utilise la source d’aléa fournie', () => {
    expect(genererMotDePasseTemporaire(() => 0)).toBe('Aa2-Aa2-Aa2');
  });
});
