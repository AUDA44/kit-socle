import { NOM_APPLICATION } from '@core/app/marque';
/**
 * Hachage des mots de passe (SECURITY_BACKUP §Comptes) : PBKDF2-SHA256, 600 000 itérations, sel aléatoire
 * de 16 octets, WebCrypto (disponible en `file://`), résultat en base64 ; comparaison à temps constant.
 */

export const ITERATIONS_PBKDF2 = 600_000;
export const OCTETS_SEL = 16;
/** Longueur de la clé dérivée (SHA-256 : 32 octets). */
export const OCTETS_HASH = 32;

export interface Empreinte {
  /** Clé dérivée, base64. */
  hash: string;
  /** Sel, base64. */
  sel: string;
  iterations: number;
}

function sousCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error(`WebCrypto indisponible : ouvrez ${NOM_APPLICATION}.html avec Edge ou Chrome.`);
  return subtle;
}

function aleatoire(n: number): Uint8Array {
  const octets = new Uint8Array(n);
  globalThis.crypto.getRandomValues(octets);
  return octets;
}

export function versBase64(octets: Uint8Array): string {
  let binaire = '';
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire);
}

export function depuisBase64(texte: string): Uint8Array {
  const binaire = atob(texte);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

async function deriver(motDePasse: string, sel: Uint8Array, iterations: number): Promise<Uint8Array> {
  const subtle = sousCrypto();
  const cle = await subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, cle, OCTETS_HASH * 8);
  return new Uint8Array(bits);
}

/** Empreinte d'un mot de passe avec un sel neuf (ou fourni). */
export async function hacherMotDePasse(motDePasse: string, options: { iterations?: number; sel?: Uint8Array } = {}): Promise<Empreinte> {
  const iterations = options.iterations ?? ITERATIONS_PBKDF2;
  const sel = options.sel ?? aleatoire(OCTETS_SEL);
  const hash = await deriver(motDePasse, sel, iterations);
  return { hash: versBase64(hash), sel: versBase64(sel), iterations };
}

/** Égalité sans sortie anticipée : la durée ne dépend pas de la position de la première différence. */
export function egaliteTempsConstant(a: Uint8Array, b: Uint8Array): boolean {
  let difference = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

/** Vrai si le mot de passe correspond à l'empreinte ; une empreinte mal formée est refusée. */
export async function verifierMotDePasse(motDePasse: string, empreinte: Empreinte): Promise<boolean> {
  let sel: Uint8Array;
  let attendu: Uint8Array;
  try {
    sel = depuisBase64(empreinte.sel);
    attendu = depuisBase64(empreinte.hash);
  } catch {
    return false;
  }
  if (!Number.isInteger(empreinte.iterations) || empreinte.iterations <= 0) return false;
  const calcule = await deriver(motDePasse, sel, empreinte.iterations);
  return egaliteTempsConstant(calcule, attendu);
}

/** Empreinte factice : un identifiant inconnu coûte le même calcul qu'un vrai compte. */
export const EMPREINTE_LEURRE: Empreinte = {
  hash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  sel: 'AAAAAAAAAAAAAAAAAAAAAA==',
  iterations: ITERATIONS_PBKDF2,
};

// Sans caractères ambigus (I, l, O, o, 0, 1).
const MAJUSCULES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MINUSCULES = 'abcdefghijkmnpqrstuvwxyz';
const CHIFFRES = '23456789';

function tirer(alphabet: string, alea: (max: number) => number): string {
  return alphabet.charAt(alea(alphabet.length));
}

/** Entier uniforme dans [0, max) (rejet pour éviter le biais du modulo). */
function aleaCrypto(max: number): number {
  const limite = Math.floor(256 / max) * max;
  for (;;) {
    const [o = 0] = aleatoire(1);
    if (o < limite) return o % max;
  }
}

/** Mot de passe temporaire de 9 caractères en trois groupes « Kp7-Rq2-Lw9 » (réinitialisation). */
export function genererMotDePasseTemporaire(alea: (max: number) => number = aleaCrypto): string {
  const groupes: string[] = [];
  for (let i = 0; i < 3; i++) groupes.push(tirer(MAJUSCULES, alea) + tirer(MINUSCULES, alea) + tirer(CHIFFRES, alea));
  return groupes.join('-');
}
