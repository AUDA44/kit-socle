/**
 * Accès aux fichiers du dossier de l’application. Deux implémentations : `FsaAdapter` (File System Access API)
 * et `MemoryAdapter` (tests, mode démo, E2E). Le reste du code ignore laquelle est utilisée.
 *
 * Les chemins sont relatifs à la racine du dossier de l’application, séparés par `/` (`projets/DEMO-2026/tickets.json`).
 */
export interface EntreeDossier {
  name: string;
  kind: 'file' | 'dir';
  lastModified?: number;
}

export interface FichierTexte {
  text: string;
  lastModified: number;
}

/**
 * Journal tenu par la base elle-même, en plus du journal du socle (V3 : table `journal` alimentée par un déclencheur).
 * Réservé à un administrateur ; sert à la conservation et au droit d'accès (RGPD).
 */
export interface JournalBase {
  /** Supprime les lignes antérieures à l'instant donné (ISO) ; renvoie le nombre de lignes supprimées. */
  purgerAvant(instant: string): Promise<number>;
  /**
   * Droit d'accès : lignes portant sur l'un des identifiants de la personne (`ids` : compte, fiche d'annuaire),
   * complètes ; lignes écrites par elle sur d'autres objets, sans l'état avant / après.
   */
  lignesDe(login: string, ids: readonly string[]): Promise<unknown[]>;
}

export interface StorageAdapter {
  readonly kind: 'fsa' | 'memory' | 'http' | 'supabase';
  /** Journal propre à la base, s'il existe (V3). */
  readonly journalBase?: JournalBase;
  /** Contenu du fichier, `null` s'il n'existe pas. */
  readText(path: string): Promise<FichierTexte | null>;
  /** Écriture atomique (fichier temporaire puis remplacement) ; crée les dossiers parents. */
  writeText(path: string, text: string): Promise<void>;
  writeBinary(path: string, data: Uint8Array): Promise<void>;
  readBinary(path: string): Promise<Uint8Array | null>;
  /** Supprime un fichier ou un dossier (avec son contenu) ; sans effet s'il n'existe pas. */
  remove(path: string): Promise<void>;
  /** Contenu direct d'un dossier, trié par nom ; liste vide si le dossier n'existe pas. `''` = racine. */
  list(dir: string): Promise<EntreeDossier[]>;
  exists(path: string): Promise<boolean>;
  /** Crée le fichier s'il n'existe pas ; `false` s'il existait déjà (base des verrous). */
  createIfAbsent(path: string, text: string): Promise<boolean>;
}

/** Chemin refusé (vide, `..`, caractère interdit sous Windows). */
export class CheminInvalideError extends Error {
  constructor(readonly chemin: string) {
    super(`Chemin de fichier invalide : « ${chemin} ».`);
    this.name = 'CheminInvalideError';
  }
}

// Caractères interdits dans un nom de fichier Windows (le partage réseau est sous Windows).
const INTERDITS_VISIBLES = /[<>:"|?*]/;
const INTERDITS = { test: (nom: string): boolean => INTERDITS_VISIBLES.test(nom) || [...nom].some((c) => c.charCodeAt(0) < 0x20) };

/**
 * Découpe un chemin relatif en segments : `\` accepté comme séparateur, `./` et `/` superflus ignorés.
 * `''` ou `'/'` = racine (liste vide). Lève `CheminInvalideError` sur `..` ou un caractère interdit.
 */
export function segmentsChemin(chemin: string): string[] {
  const segments = chemin
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s !== '' && s !== '.');
  for (const s of segments) {
    if (s === '..' || INTERDITS.test(s) || s.trim() !== s || s.endsWith('.')) throw new CheminInvalideError(chemin);
  }
  return segments;
}

/** Forme canonique d'un chemin (`a/b/c.json`). */
export function normaliserChemin(chemin: string): string {
  return segmentsChemin(chemin).join('/');
}

/** Segments d'un chemin de fichier : au moins un segment (le nom du fichier). */
export function segmentsFichier(chemin: string): { dossier: string[]; nom: string } {
  const segments = segmentsChemin(chemin);
  const nom = segments.pop();
  if (nom === undefined) throw new CheminInvalideError(chemin);
  return { dossier: segments, nom };
}

/** Assemble des morceaux de chemin (`joindreChemin('projets/DEMO-2026', 'tickets.json')`). */
export function joindreChemin(...morceaux: string[]): string {
  return normaliserChemin(morceaux.join('/'));
}

/** Texte → octets UTF-8. */
export function versOctets(texte: string): Uint8Array {
  return new TextEncoder().encode(texte);
}

/** Octets UTF-8 → texte. */
export function depuisOctets(octets: Uint8Array): string {
  return new TextDecoder('utf-8').decode(octets);
}

/** Forme écrite d'un fichier JSON : indenté de 2 espaces, fin de ligne finale (lisible et éditable à la main). */
export function serialiserJson(valeur: unknown): string {
  return JSON.stringify(valeur, null, 2) + '\n';
}
