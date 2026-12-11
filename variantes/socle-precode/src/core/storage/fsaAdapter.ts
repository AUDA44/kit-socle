import {
  CheminInvalideError,
  normaliserChemin,
  segmentsChemin,
  segmentsFichier,
  versOctets,
  type EntreeDossier,
  type FichierTexte,
  type StorageAdapter,
} from './adapter';
import { ErreurStockage, PermissionRefuseeError, TypeEntreeError } from './errors';

// ───────────────────────── Sous-ensemble de la File System Access API utilisé ─────────────────────────
// Déclaré ici (et non pris dans lib.dom) : les méthodes de permission et `showDirectoryPicker` n'y figurent pas,
// et un faux dossier en mémoire peut implémenter ces interfaces dans les tests.

export type EtatPermission = 'granted' | 'denied' | 'prompt';
export interface DescripteurPermission {
  mode: 'read' | 'readwrite';
}

export interface ContenuFichierFsa {
  readonly lastModified: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface FluxEcritureFsa {
  write(data: string | Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

export interface FichierFsa {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<ContenuFichierFsa>;
  createWritable(options?: { keepExistingData?: boolean }): Promise<FluxEcritureFsa>;
}

export interface RepertoireFsa {
  readonly kind: 'directory';
  readonly name: string;
  isSameEntry?(other: RepertoireFsa): Promise<boolean>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<RepertoireFsa>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FichierFsa>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  values(): AsyncIterable<FichierFsa | RepertoireFsa>;
  queryPermission?(descripteur: DescripteurPermission): Promise<EtatPermission>;
  requestPermission?(descripteur: DescripteurPermission): Promise<EtatPermission>;
}

/** Fenêtre éventuellement dotée du sélecteur de dossier (Chrome, Edge). */
export interface FenetreAvecSelecteur {
  showDirectoryPicker?: (options?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<RepertoireFsa>;
}

/** Vrai si l'objet ressemble à un `FileSystemDirectoryHandle` (valeur relue d'IndexedDB, par exemple). */
export function estRepertoireFsa(valeur: unknown): valeur is RepertoireFsa {
  if (typeof valeur !== 'object' || valeur === null) return false;
  const v = valeur as Record<string, unknown>;
  return v.kind === 'directory' && typeof v.getDirectoryHandle === 'function' && typeof v.getFileHandle === 'function';
}

/** Le navigateur permet-il de choisir un dossier (File System Access API) ? */
export function selecteurDisponible(fenetre: FenetreAvecSelecteur): boolean {
  return typeof fenetre.showDirectoryPicker === 'function';
}

const LECTURE_ECRITURE: DescripteurPermission = { mode: 'readwrite' };

/** État de la permission en lecture-écriture (sans demander) ; `granted` si l'API de permission est absente. */
export async function etatPermission(racine: RepertoireFsa): Promise<EtatPermission> {
  if (!racine.queryPermission) return 'granted';
  try {
    return await racine.queryPermission(LECTURE_ECRITURE);
  } catch {
    return 'prompt';
  }
}

/** Demande la permission en lecture-écriture (geste utilisateur requis). */
export async function demanderPermission(racine: RepertoireFsa): Promise<EtatPermission> {
  if (!racine.requestPermission) return etatPermission(racine);
  try {
    return await racine.requestPermission(LECTURE_ECRITURE);
  } catch {
    return 'denied';
  }
}

/** Nom d'une `DOMException` (ou de toute erreur nommée). */
function nomErreur(e: unknown): string {
  return typeof e === 'object' && e !== null && 'name' in e && typeof e.name === 'string' ? e.name : '';
}

/** L'utilisateur a fermé le sélecteur de dossier sans choisir. */
export function estAnnulation(e: unknown): boolean {
  return nomErreur(e) === 'AbortError';
}

/** Erreur du navigateur → erreur de stockage compréhensible. */
function traduire(e: unknown, chemin: string, attendu: 'file' | 'dir'): unknown {
  if (e instanceof ErreurStockage) return e;
  switch (nomErreur(e)) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new PermissionRefuseeError(chemin || null);
    case 'TypeMismatchError':
      return new TypeEntreeError(chemin, attendu);
    case 'NoModificationAllowedError':
      return new ErreurStockage(`${chemin} est en cours d’utilisation par un autre programme. Réessayez.`);
    case 'QuotaExceededError':
      return new ErreurStockage(`Espace disque insuffisant pour enregistrer ${chemin}.`);
    default:
      return e;
  }
}

const estAbsent = (e: unknown) => nomErreur(e) === 'NotFoundError';

/**
 * Adaptateur File System Access API, construit sur la racine du dossier de l’application.
 * Écriture atomique : `createWritable()` écrit dans un fichier temporaire du navigateur qui remplace
 * le fichier à `close()` ; en cas d'erreur le flux est abandonné et l'ancien contenu reste intact.
 */
export class FsaAdapter implements StorageAdapter {
  readonly kind = 'fsa' as const;

  constructor(readonly racine: RepertoireFsa) {}

  /** Nom du dossier racine choisi par l'utilisateur. */
  get nom(): string {
    return this.racine.name;
  }

  /** Dossier au bout des segments ; `null` s'il manque (sauf `creer`). */
  private async dossier(segments: readonly string[], creer: boolean): Promise<RepertoireFsa | null> {
    let courant = this.racine;
    for (let i = 0; i < segments.length; i++) {
      try {
        courant = await courant.getDirectoryHandle(segments[i] as string, { create: creer });
      } catch (e) {
        if (estAbsent(e)) return null;
        throw traduire(e, segments.slice(0, i + 1).join('/'), 'dir');
      }
    }
    return courant;
  }

  private async fichier(chemin: string, creer: boolean): Promise<FichierFsa | null> {
    const { dossier, nom } = segmentsFichier(chemin);
    const parent = await this.dossier(dossier, creer);
    if (!parent) return null;
    try {
      return await parent.getFileHandle(nom, { create: creer });
    } catch (e) {
      if (estAbsent(e)) return null;
      throw traduire(e, normaliserChemin(chemin), 'file');
    }
  }

  private async contenu(chemin: string): Promise<ContenuFichierFsa | null> {
    const f = await this.fichier(chemin, false);
    if (!f) return null;
    try {
      return await f.getFile();
    } catch (e) {
      if (estAbsent(e)) return null;
      throw traduire(e, normaliserChemin(chemin), 'file');
    }
  }

  private async ecrire(chemin: string, data: Uint8Array): Promise<void> {
    const f = await this.fichier(chemin, true);
    if (!f) throw new CheminInvalideError(chemin);
    let flux: FluxEcritureFsa;
    try {
      flux = await f.createWritable({ keepExistingData: false });
    } catch (e) {
      throw traduire(e, normaliserChemin(chemin), 'file');
    }
    try {
      await flux.write(data);
      await flux.close();
    } catch (e) {
      await flux.abort().catch(() => undefined);
      throw traduire(e, normaliserChemin(chemin), 'file');
    }
  }

  async readText(path: string): Promise<FichierTexte | null> {
    const c = await this.contenu(path);
    return c ? { text: await c.text(), lastModified: c.lastModified } : null;
  }

  async writeText(path: string, text: string): Promise<void> {
    await this.ecrire(path, versOctets(text));
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    await this.ecrire(path, data);
  }

  async readBinary(path: string): Promise<Uint8Array | null> {
    const c = await this.contenu(path);
    return c ? new Uint8Array(await c.arrayBuffer()) : null;
  }

  async remove(path: string): Promise<void> {
    const segments = segmentsChemin(path);
    const nom = segments.pop();
    if (nom === undefined) throw new CheminInvalideError(path);
    const parent = await this.dossier(segments, false);
    if (!parent) return;
    try {
      await parent.removeEntry(nom, { recursive: true });
    } catch (e) {
      if (estAbsent(e)) return;
      throw traduire(e, normaliserChemin(path), 'file');
    }
  }

  async list(dir: string): Promise<EntreeDossier[]> {
    const segments = segmentsChemin(dir);
    const dossier = await this.dossier(segments, false);
    if (!dossier) return [];
    const entrees: EntreeDossier[] = [];
    try {
      for await (const h of dossier.values()) {
        if (h.kind === 'file') {
          const f = await h.getFile();
          entrees.push({ name: h.name, kind: 'file', lastModified: f.lastModified });
        } else {
          entrees.push({ name: h.name, kind: 'dir' });
        }
      }
    } catch (e) {
      if (estAbsent(e)) return [];
      throw traduire(e, segments.join('/'), 'dir');
    }
    return entrees.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }

  async exists(path: string): Promise<boolean> {
    const segments = segmentsChemin(path);
    const nom = segments.pop();
    if (nom === undefined) return true;
    let parent: RepertoireFsa | null;
    try {
      parent = await this.dossier(segments, false);
    } catch (e) {
      if (e instanceof TypeEntreeError) return false;
      throw e;
    }
    if (!parent) return false;
    const p = parent;
    for (const essai of [() => p.getFileHandle(nom), () => p.getDirectoryHandle(nom)]) {
      try {
        await essai();
        return true;
      } catch (e) {
        const n = nomErreur(e);
        if (n !== 'NotFoundError' && n !== 'TypeMismatchError') throw traduire(e, normaliserChemin(path), 'file');
      }
    }
    return false;
  }

  /**
   * La File System Access API n'offre pas de création exclusive : on vérifie l'absence, on écrit,
   * puis on relit. Si un autre poste a écrit entre-temps, le contenu relu diffère et on renvoie `false`.
   * Les verrous (`locks.ts`) écrivent un jeton unique pour que cette relecture soit discriminante.
   */
  async createIfAbsent(path: string, text: string): Promise<boolean> {
    if (await this.contenu(path)) return false;
    await this.writeText(path, text);
    const relu = await this.readText(path);
    return relu !== null && relu.text === text;
  }
}
