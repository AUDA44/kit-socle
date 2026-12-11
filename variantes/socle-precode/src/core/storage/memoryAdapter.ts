import {
  CheminInvalideError,
  depuisOctets,
  normaliserChemin,
  segmentsChemin,
  segmentsFichier,
  versOctets,
  type EntreeDossier,
  type FichierTexte,
  type StorageAdapter,
} from './adapter';
import { TypeEntreeError } from './errors';

interface NoeudFichier {
  kind: 'file';
  data: Uint8Array;
  lastModified: number;
}
interface NoeudDossier {
  kind: 'dir';
  enfants: Map<string, Noeud>;
}
type Noeud = NoeudFichier | NoeudDossier;

export interface OptionsMemoryAdapter {
  /** Fichiers initiaux : chemin → contenu texte ou binaire. */
  fichiers?: Readonly<Record<string, string | Uint8Array>>;
  /** Horloge (ms) ; `Date.now` par défaut. */
  horloge?: () => number;
}

/**
 * Adaptateur en mémoire (tests, mode démo, E2E) : même comportement que `FsaAdapter`
 * (arborescence de dossiers, création récursive, `lastModified` strictement croissant).
 */
export class MemoryAdapter implements StorageAdapter {
  readonly kind = 'memory' as const;
  private readonly racine: NoeudDossier = { kind: 'dir', enfants: new Map() };
  private readonly horloge: () => number;
  private dernierHorodatage = 0;

  constructor(options: OptionsMemoryAdapter = {}) {
    this.horloge = options.horloge ?? Date.now;
    for (const [chemin, contenu] of Object.entries(options.fichiers ?? {})) {
      this.ecrire(chemin, typeof contenu === 'string' ? versOctets(contenu) : contenu);
    }
  }

  private horodatage(): number {
    this.dernierHorodatage = Math.max(this.horloge(), this.dernierHorodatage + 1);
    return this.dernierHorodatage;
  }

  /** Nœud au chemin donné, `null` s'il manque un maillon ; lève si un fichier se trouve sur le trajet. */
  private trouver(segments: readonly string[]): Noeud | null {
    let courant: Noeud = this.racine;
    for (let i = 0; i < segments.length; i++) {
      if (courant.kind !== 'dir') throw new TypeEntreeError(segments.slice(0, i).join('/'), 'dir');
      const suivant: Noeud | undefined = courant.enfants.get(segments[i] as string);
      if (!suivant) return null;
      courant = suivant;
    }
    return courant;
  }

  private dossier(segments: readonly string[], creer: boolean): NoeudDossier | null {
    let courant: NoeudDossier = this.racine;
    for (let i = 0; i < segments.length; i++) {
      const nom = segments[i] as string;
      let suivant = courant.enfants.get(nom);
      if (!suivant) {
        if (!creer) return null;
        suivant = { kind: 'dir', enfants: new Map() };
        courant.enfants.set(nom, suivant);
      }
      if (suivant.kind !== 'dir') throw new TypeEntreeError(segments.slice(0, i + 1).join('/'), 'dir');
      courant = suivant;
    }
    return courant;
  }

  private fichier(chemin: string): NoeudFichier | null {
    const { dossier, nom } = segmentsFichier(chemin);
    const parent = this.dossier(dossier, false);
    const noeud = parent?.enfants.get(nom);
    if (!noeud) return null;
    if (noeud.kind !== 'file') throw new TypeEntreeError(normaliserChemin(chemin), 'file');
    return noeud;
  }

  private ecrire(chemin: string, data: Uint8Array): void {
    const { dossier, nom } = segmentsFichier(chemin);
    const parent = this.dossier(dossier, true) as NoeudDossier;
    const existant = parent.enfants.get(nom);
    if (existant?.kind === 'dir') throw new TypeEntreeError(normaliserChemin(chemin), 'file');
    parent.enfants.set(nom, { kind: 'file', data: data.slice(), lastModified: this.horodatage() });
  }

  async readText(path: string): Promise<FichierTexte | null> {
    const f = this.fichier(path);
    return f ? { text: depuisOctets(f.data), lastModified: f.lastModified } : null;
  }

  async writeText(path: string, text: string): Promise<void> {
    this.ecrire(path, versOctets(text));
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    this.ecrire(path, data);
  }

  async readBinary(path: string): Promise<Uint8Array | null> {
    const f = this.fichier(path);
    return f ? f.data.slice() : null;
  }

  async remove(path: string): Promise<void> {
    const segments = segmentsChemin(path);
    const nom = segments.pop();
    if (nom === undefined) throw new CheminInvalideError(path);
    this.dossier(segments, false)?.enfants.delete(nom);
  }

  async list(dir: string): Promise<EntreeDossier[]> {
    const noeud = this.trouver(segmentsChemin(dir));
    if (!noeud) return [];
    if (noeud.kind !== 'dir') throw new TypeEntreeError(normaliserChemin(dir), 'dir');
    return [...noeud.enfants.entries()]
      .map(([name, n]): EntreeDossier => (n.kind === 'file' ? { name, kind: 'file', lastModified: n.lastModified } : { name, kind: 'dir' }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }

  async exists(path: string): Promise<boolean> {
    try {
      return this.trouver(segmentsChemin(path)) !== null;
    } catch (e) {
      if (e instanceof TypeEntreeError) return false;
      throw e;
    }
  }

  async createIfAbsent(path: string, text: string): Promise<boolean> {
    // Vérification et création dans le même tour de boucle : atomique en mémoire.
    if (this.fichier(path)) return false;
    this.ecrire(path, versOctets(text));
    return true;
  }

  /** Copie texte de tous les fichiers (chemin → contenu), pour les tests et l'export de la démo. */
  instantane(): Record<string, string> {
    const resultat: Record<string, string> = {};
    const parcourir = (dossier: NoeudDossier, prefixe: string) => {
      for (const [nom, n] of dossier.enfants) {
        const chemin = prefixe ? `${prefixe}/${nom}` : nom;
        if (n.kind === 'file') resultat[chemin] = depuisOctets(n.data);
        else parcourir(n, chemin);
      }
    };
    parcourir(this.racine, '');
    return resultat;
  }
}
