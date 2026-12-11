/** Logique pure du tableau paginé : tri, recherche, pagination (aucune dépendance React). */

export type SensTri = 'asc' | 'desc';
export interface EtatTri {
  cle: string;
  sens: SensTri;
}
export type ValeurTri = string | number | boolean | Date | null | undefined;

const COLLATEUR = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

/** Ramène une valeur à un nombre, un texte, ou `null` (valeur vide : toujours placée en dernier). */
function normaliser(v: ValeurTri): string | number | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) {
    const t = v.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') return v.trim() === '' ? null : v;
  return Number.isNaN(v) ? null : v;
}

function comparerNormalisees(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return COLLATEUR.compare(String(a), String(b));
}

/** Compare deux valeurs en ordre croissant : nombres et dates numériquement, textes à la française, vides en dernier. */
export function comparerValeurs(a: ValeurTri, b: ValeurTri): number {
  const na = normaliser(a);
  const nb = normaliser(b);
  if (na === null || nb === null) return na === nb ? 0 : na === null ? 1 : -1;
  return comparerNormalisees(na, nb);
}

/** Tri stable ; les valeurs vides restent en dernier dans les deux sens. Ne modifie pas l'entrée. */
export function trierLignes<T>(lignes: readonly T[], valeur: (ligne: T) => ValeurTri, sens: SensTri): T[] {
  const facteur = sens === 'asc' ? 1 : -1;
  const indexees = lignes.map((ligne, index) => ({ ligne, index, v: normaliser(valeur(ligne)) }));
  indexees.sort((x, y) => {
    if (x.v === null || y.v === null) return x.v === y.v ? x.index - y.index : x.v === null ? 1 : -1;
    const c = comparerNormalisees(x.v, y.v) * facteur;
    return c !== 0 ? c : x.index - y.index;
  });
  return indexees.map((e) => e.ligne);
}

/** Cycle d'un clic sur l'en-tête : aucun tri → croissant → décroissant → aucun tri ; une autre colonne repart en croissant. */
export function sensSuivant(tri: EtatTri | null, cle: string): EtatTri | null {
  if (!tri || tri.cle !== cle) return { cle, sens: 'asc' };
  return tri.sens === 'asc' ? { cle, sens: 'desc' } : null;
}

export function ariaSort(tri: EtatTri | null, cle: string): 'ascending' | 'descending' | 'none' {
  if (!tri || tri.cle !== cle) return 'none';
  return tri.sens === 'asc' ? 'ascending' : 'descending';
}

/** Minuscules sans accents, pour une recherche tolérante. */
export function normaliserTexte(texte: string): string {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr').trim();
}

/** Garde les lignes dont le texte contient tous les mots de la recherche (insensible à la casse et aux accents). */
export function filtrerLignes<T>(lignes: readonly T[], recherche: string, texte: (ligne: T) => string): T[] {
  const mots = normaliserTexte(recherche).split(/\s+/).filter(Boolean);
  if (mots.length === 0) return [...lignes];
  return lignes.filter((ligne) => {
    const cible = normaliserTexte(texte(ligne));
    return mots.every((m) => cible.includes(m));
  });
}

export interface PagePaginee<T> {
  lignes: T[];
  /** Page effective (1 à `nbPages`), ramenée dans les bornes. */
  page: number;
  nbPages: number;
  /** Rang (à partir de 1) de la première ligne de la page, 0 s'il n'y en a aucune. */
  premier: number;
  dernier: number;
  total: number;
}

export function paginer<T>(lignes: readonly T[], page: number, taille: number): PagePaginee<T> {
  const t = Math.max(1, Math.floor(taille) || 1);
  const total = lignes.length;
  const nbPages = Math.max(1, Math.ceil(total / t));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), nbPages);
  const debut = (p - 1) * t;
  const fin = Math.min(total, debut + t);
  return { lignes: lignes.slice(debut, fin), page: p, nbPages, premier: total === 0 ? 0 : debut + 1, dernier: fin, total };
}

const ESPACE_INSECABLE = '\u00a0';
const ESPACES_FINES = new RegExp('[\\u202f\\u00a0]', 'g');

/** Nombre à la française avec espace insécable (2 000). */
export function formaterNombre(n: number): string {
  return n.toLocaleString('fr-FR').replace(ESPACES_FINES, ESPACE_INSECABLE);
}

/** « 1–25 sur 2 000 » (ou « 0 résultat »). */
export function libellePlage(p: Pick<PagePaginee<unknown>, 'premier' | 'dernier' | 'total'>): string {
  if (p.total === 0) return '0 résultat';
  return `${formaterNombre(p.premier)}–${formaterNombre(p.dernier)} sur ${formaterNombre(p.total)}`;
}
