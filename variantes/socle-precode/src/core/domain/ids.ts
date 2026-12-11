/**
 * Identifiants stables : références métier lisibles (`CTR-001`, `CMD-0042`)
 * et identifiants techniques `prefixe_` + 8 caractères aléatoires.
 */

/** Nombre de chiffres d'une référence par défaut (complété par des zéros). */
export const CHIFFRES_REF = 3;

/** Préfixes des identifiants techniques. */
export const PREFIXES_ID = {
  personne: 'p',
  vue: 'vue',
  session: 'ses',
} as const;

export type PrefixeId = (typeof PREFIXES_ID)[keyof typeof PREFIXES_ID];

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Numéro d'une référence du préfixe donné ('CTR-012' → 12), null si elle n'en est pas une. */
export function numeroRef(prefixe: string, ref: string): number | null {
  const m = new RegExp(`^${echapper(prefixe)}-(\\d+)$`, 'i').exec(ref.trim());
  return m ? Number(m[1]) : null;
}

/** Met en forme une référence : formaterRef('CTR', 5) → 'CTR-005' ; formaterRef('LOT', 5, 2) → 'LOT-05'. */
export function formaterRef(prefixe: string, numero: number, chiffres = CHIFFRES_REF): string {
  return `${prefixe}-${String(numero).padStart(chiffres, '0')}`;
}

/** Prochaine référence libre : prochaineRef('CTR', ['CTR-001', 'CTR-012']) → 'CTR-013'. */
export function prochaineRef(prefixe: string, existantes: Iterable<string>, chiffres = CHIFFRES_REF): string {
  let max = 0;
  for (const ref of existantes) {
    const n = numeroRef(prefixe, ref);
    if (n !== null && n > max) max = n;
  }
  return formaterRef(prefixe, max + 1, chiffres);
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const LONGUEUR_ALEA = 8;

/** Source d'octets aléatoires (injectable pour les tests). */
export type SourceAleatoire = (taille: number) => Uint8Array;

const aleaCrypto: SourceAleatoire = (taille) => globalThis.crypto.getRandomValues(new Uint8Array(taille));

/** Identifiant technique : idAleatoire('p') → 'p_k3x9m2qa'. */
export function idAleatoire(prefixe: string, alea: SourceAleatoire = aleaCrypto): string {
  const octets = alea(LONGUEUR_ALEA);
  const suffixe = Array.from({ length: LONGUEUR_ALEA }, (_, i) => ALPHABET[(octets[i] ?? 0) % ALPHABET.length]).join('');
  return `${prefixe}_${suffixe}`;
}

const ESSAIS_MAX = 1000;

/** Identifiant technique absent de `existants` (nouveau tirage en cas de collision). */
export function idUnique(prefixe: string, existants: ReadonlySet<string>, alea: SourceAleatoire = aleaCrypto): string {
  // Récursion bornée plutôt que compteur mutable : un mutant ne peut pas boucler sans fin (mutation testing).
  const tirer = (essai: number): string => {
    if (essai >= ESSAIS_MAX) throw new Error(`Impossible de générer un identifiant « ${prefixe}_ » libre.`);
    const id = idAleatoire(prefixe, alea);
    return existants.has(id) ? tirer(essai + 1) : id;
  };
  return tirer(0);
}

/** Vrai si `id` a la forme `prefixe_` + 8 caractères [a-z0-9]. */
export function estIdAleatoire(id: string, prefixe?: string): boolean {
  const p = prefixe === undefined ? '[a-z]+' : echapper(prefixe);
  return new RegExp(`^${p}_[a-z0-9]{${LONGUEUR_ALEA}}$`).test(id);
}
