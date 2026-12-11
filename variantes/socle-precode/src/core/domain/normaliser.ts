/**
 * Normalisation de textes et rapprochement de noms de personnes (import Excel, recherche, référentiels).
 * Comparaisons toujours sans accents, sans casse et sans espaces parasites.
 */
import type { Personne } from '@core/annuaire/domain/types';

/** Réduit les blancs (espaces insécables compris) à un espace simple et retire ceux des extrémités. */
export function nettoyerEspaces(texte: string): string {
  return texte.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
}

/** Retire les accents et ligatures (é → e, œ → oe), sans changer la casse. */
export function sansAccents(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE');
}

/** Forme de comparaison : sans accents, minuscules, blancs réduits. `null`/`undefined` → ''. */
export function normaliser(texte: string | null | undefined): string {
  if (texte === null || texte === undefined) return '';
  return nettoyerEspaces(sansAccents(texte).toLowerCase());
}

/** Égalité de deux textes au sens de `normaliser`. */
export function memeTexte(a: string | null | undefined, b: string | null | undefined): boolean {
  return normaliser(a) === normaliser(b);
}

/** Identifiant lisible dérivé d'un libellé : 'Préparation & Paramétrage' → 'preparation-parametrage'. */
export function slugifier(texte: string): string {
  return normaliser(texte)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Cherche un libellé dans une liste de référence (sans accents ni casse) ; renvoie le libellé de référence. */
export function trouverLibelle(valeur: string | null | undefined, reference: readonly string[]): string | null {
  const cle = normaliser(valeur);
  if (cle === '') return null;
  return reference.find((r) => normaliser(r) === cle) ?? null;
}

/** Libellé de module officiel à partir d'un libellé ou d'un alias ('RP33' → 'RP 33'). */
export function normaliserModule(
  valeur: string | null | undefined,
  modules: readonly { libelle: string; alias: readonly string[] }[],
): string | null {
  const cle = normaliser(valeur);
  if (cle === '') return null;
  const compacte = cle.replace(/[\s._-]+/g, '');
  for (const m of modules) {
    const candidats = [m.libelle, ...m.alias].map(normaliser);
    if (candidats.includes(cle)) return m.libelle;
  }
  for (const m of modules) {
    const candidats = [m.libelle, ...m.alias].map((c) => normaliser(c).replace(/[\s._-]+/g, ''));
    if (candidats.includes(compacte)) return m.libelle;
  }
  return null;
}

const SEPARATEURS_PERSONNES = /\s*[/+,&;\n\r]\s*|\s+et\s+/i;

/**
 * Découpe une liste de personnes saisie librement.
 * Séparateurs : `/ + , & ;`, retour à la ligne et le mot « et ».
 * 'Camille & Lucas / Hugo; Théo et Inès' → ['Camille', 'Lucas', 'Hugo', 'Théo', 'Inès'].
 */
export function decouperPersonnes(texte: string | null | undefined): string[] {
  if (texte === null || texte === undefined) return [];
  const resultat: string[] = [];
  const vus = new Set<string>();
  for (const morceau of texte.split(SEPARATEURS_PERSONNES)) {
    const nom = nettoyerEspaces(morceau);
    const cle = normaliser(nom);
    if (cle === '' || vus.has(cle)) continue;
    vus.add(cle);
    resultat.push(nom);
  }
  return resultat;
}

/** Clé de comparaison d'un nom : normalisé, ponctuation (. - ') remplacée par des espaces. */
export function cleNom(texte: string | null | undefined): string {
  return nettoyerEspaces(normaliser(texte).replace(/[.'’\-_]/g, ' '));
}

export type PersonneRapprochable = Pick<Personne, 'id' | 'nom' | 'prenom' | 'alias'> & {
  email?: string | null;
};

export type ResultatRapprochementIdentite<T extends PersonneRapprochable> =
  | { statut: 'correspondance'; personne: T; par: 'id' | 'email' | 'nom'; emailAmbigu: boolean }
  | { statut: 'introuvable'; candidats: readonly T[] }
  | { statut: 'ambigu'; candidats: readonly T[] }
  | { statut: 'divergence'; candidats: readonly T[] };

/** Variantes exactes acceptées pour une personne : « Prénom Nom », « NOM Prénom », alias, e-mail. */
function variantesExactes(p: PersonneRapprochable): string[] {
  const nom = cleNom(p.nom);
  const prenom = cleNom(p.prenom);
  const v = [`${prenom} ${nom}`, `${nom} ${prenom}`, ...p.alias.map(cleNom)];
  if (p.email) v.push(cleNom(p.email));
  return v.filter((s) => s.trim() !== '').map((s) => s.trim());
}

function correspondAuNom(saisie: string, personne: PersonneRapprochable): boolean {
  const cle = cleNom(saisie);
  const nom = cleNom(personne.nom);
  const prenom = cleNom(personne.prenom);
  return [`${prenom} ${nom}`, `${nom} ${prenom}`, ...personne.alias.map(cleNom), ...variantesAbregees(personne), prenom, nom].some(
    (variante) => variante !== '' && variante === cle,
  );
}

/**
 * Rapproche une identité Excel sans fusion implicite en cas de divergence :
 * e-mail unique prioritaire, puis nom complet ou alias exact et non ambigu.
 */
export function rapprocherPersonneParIdentite<T extends PersonneRapprochable>(
  nom: string | null | undefined,
  email: string | null | undefined,
  personnes: readonly T[],
): ResultatRapprochementIdentite<T> {
  const emailCle = normaliser(email);
  const emailCandidats = emailCle ? personnes.filter((personne) => normaliser(personne.email) === emailCle) : [];
  const parId = personnes.find((personne) => personne.id === nettoyerEspaces(nom ?? ''));
  if (parId) {
    if (emailCle && ((parId.email && normaliser(parId.email) !== emailCle) || emailCandidats.some((p) => p.id !== parId.id))) {
      return { statut: 'divergence', candidats: [...new Map([parId, ...emailCandidats].map((p) => [p.id, p])).values()] };
    }
    return { statut: 'correspondance', personne: parId, par: 'id', emailAmbigu: false };
  }
  const exacts = nom ? personnes.filter((personne) => variantesExactes(personne).includes(cleNom(nom))) : [];
  const nomCandidats = exacts.length ? exacts : nom ? personnes.filter((personne) => correspondAuNom(nom, personne)) : [];

  if (emailCandidats.length === 1) {
    const personne = emailCandidats[0];
    if (!personne) return { statut: 'introuvable', candidats: [] };
    if (nom && !correspondAuNom(nom, personne)) {
      const candidats = new Map([personne, ...nomCandidats].map((candidate) => [candidate.id, candidate]));
      return { statut: 'divergence', candidats: [...candidats.values()] };
    }
    return { statut: 'correspondance', personne, par: 'email', emailAmbigu: false };
  }

  if (nomCandidats.length === 1) {
    const personne = nomCandidats[0];
    if (!personne) return { statut: 'introuvable', candidats: [] };
    if (emailCle && personne.email && normaliser(personne.email) !== emailCle) {
      return { statut: 'divergence', candidats: [personne] };
    }
    if (!exacts.length) return { statut: 'ambigu', candidats: nomCandidats };
    return {
      statut: 'correspondance',
      personne,
      par: 'nom',
      emailAmbigu: emailCandidats.length > 1,
    };
  }

  if (emailCandidats.length > 1 || nomCandidats.length > 1) {
    const uniques = new Map([...emailCandidats, ...nomCandidats].map((personne) => [personne.id, personne]));
    return { statut: 'ambigu', candidats: [...uniques.values()] };
  }

  return { statut: 'introuvable', candidats: [] };
}

/** Variantes abrégées : « Prénom N », « N Prénom », « P Nom ». */
function variantesAbregees(p: PersonneRapprochable): string[] {
  const nom = cleNom(p.nom);
  const prenom = cleNom(p.prenom);
  if (nom === '' || prenom === '') return [];
  return [`${prenom} ${nom.charAt(0)}`, `${nom.charAt(0)} ${prenom}`, `${prenom.charAt(0)} ${nom}`, `${nom} ${prenom.charAt(0)}`];
}

function unique<T extends PersonneRapprochable>(candidats: T[]): T | null {
  const ids = new Set(candidats.map((c) => c.id));
  return ids.size === 1 ? (candidats[0] ?? null) : null;
}

/**
 * Rapproche un nom de l'annuaire (sans accents, casse ni espaces parasites).
 * Ordre : nom complet / alias / e-mail → forme abrégée (« Hugo M. ») → prénom ou nom seul.
 * Renvoie null si aucun ou plusieurs candidats (ambiguïté).
 */
export function rapprocherPersonne<T extends PersonneRapprochable>(saisie: string | null | undefined, personnes: readonly T[]): T | null {
  const cle = cleNom(saisie);
  if (cle === '') return null;
  const etapes: ((p: T) => boolean)[] = [
    (p) => p.id === nettoyerEspaces(saisie ?? ''),
    (p) => variantesExactes(p).includes(cle),
    (p) => variantesAbregees(p).includes(cle),
    (p) => cleNom(p.prenom) === cle || cleNom(p.nom) === cle,
  ];
  for (const etape of etapes) {
    const candidats = personnes.filter(etape);
    if (candidats.length > 0) return unique(candidats);
  }
  return null;
}

/** Découpe puis rapproche une liste de personnes : ids trouvés + noms libres non rapprochés. */
export function rapprocherPersonnes<T extends PersonneRapprochable>(
  texte: string | null | undefined,
  personnes: readonly T[],
): { ids: string[]; libres: string[] } {
  const ids: string[] = [];
  const libres: string[] = [];
  for (const nom of decouperPersonnes(texte)) {
    const p = rapprocherPersonne(nom, personnes);
    if (p) {
      if (!ids.includes(p.id)) ids.push(p.id);
    } else {
      libres.push(nom);
    }
  }
  return { ids, libres };
}

/** Initiales d'une personne : 'Camille', 'Roy' → 'CR'. */
export function initiales(prenom: string, nom: string): string {
  const i = (s: string) => sansAccents(nettoyerEspaces(s)).charAt(0).toUpperCase();
  return `${i(prenom)}${i(nom)}`;
}

/** Identifiant de connexion normalisé (`  Hugo.Martin ` → `hugo.martin`). */
export function normaliserLogin(saisie: string): string {
  return saisie.trim().toLowerCase();
}

/** Message d'erreur d'un identifiant, `null` s'il est valide. */
export function erreurLogin(login: string): string | null {
  if (!login) return 'L’identifiant est obligatoire.';
  if (login.length > 64) return 'L’identifiant est trop long (64 caractères au plus).';
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(login)) {
    return 'Lettres sans accent, chiffres, point, tiret ou souligné uniquement (ex. prenom.nom).';
  }
  return null;
}

/**
 * Sépare un nom saisi en prénom / nom. Format Annuaire « NOM Prénom » : les mots entièrement
 * en majuscules forment le nom. Sinon « Prénom Nom » (dernier mot = nom).
 */
export function separerNomPrenom(saisie: string): { prenom: string; nom: string } {
  const mots = nettoyerEspaces(saisie)
    .split(' ')
    .filter((m) => m !== '');
  if (mots.length === 0) return { prenom: '', nom: '' };
  if (mots.length === 1) return { prenom: '', nom: mots[0] ?? '' };
  const estMajuscule = (m: string) => /\p{L}/u.test(m) && m === m.toUpperCase();
  const majuscules = mots.filter(estMajuscule);
  if (majuscules.length > 0 && majuscules.length < mots.length) {
    return { nom: majuscules.join(' '), prenom: mots.filter((m) => !estMajuscule(m)).join(' ') };
  }
  return { prenom: mots.slice(0, -1).join(' '), nom: mots[mots.length - 1] ?? '' };
}
