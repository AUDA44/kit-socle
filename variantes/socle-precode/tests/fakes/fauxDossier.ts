import type { ContenuFichierFsa, EtatPermission, FichierFsa, FluxEcritureFsa, RepertoireFsa } from '@core/storage/fsaAdapter';

export interface OptionsFauxDossier {
  /** Nom du dossier racine. */
  nom?: string;
  /** Identité stable du faux handle, pour les tests de persistance. */
  identite?: string;
  /** Réponse de `queryPermission` au départ (`granted` par défaut). */
  permission?: EtatPermission;
  /** Réponse de `requestPermission` (`granted` par défaut). */
  reponseDemande?: EtatPermission;
  /** Fichiers initiaux : chemin → texte. */
  fichiers?: Record<string, string>;
}

export interface FauxDossier extends RepertoireFsa {
  __identite: string;
  /** Tous les fichiers : chemin → texte. */
  instantane(): Record<string, string>;
  /** Dossiers existants (chemins), y compris vides. */
  dossiers(): string[];
  definirPermission(etat: EtatPermission): void;
  /** Les prochaines écritures de ce fichier échouent en cours de flux (test d'atomicité). */
  faireEchouerEcriture(chemin: string): void;
}

/**
 * Faux `FileSystemDirectoryHandle` en mémoire, fidèle au comportement de Chrome : `NotFoundError`,
 * `TypeMismatchError`, `InvalidModificationError`, `NotAllowedError` sans permission, et écriture
 * atomique (le contenu n'est remplacé qu'à `close()`).
 *
 * La fonction est autonome (aucune référence extérieure) : les tests E2E l'injectent dans la page
 * via `fabriqueFauxDossier.toString()` pour remplacer `showDirectoryPicker`.
 */
export function fabriqueFauxDossier() {
  interface NoeudF {
    kind: 'file';
    data: Uint8Array;
    lastModified: number;
    supprime: boolean;
  }
  interface NoeudD {
    kind: 'directory';
    enfants: Map<string, NoeudF | NoeudD>;
    supprime: boolean;
  }
  interface Contexte {
    permission: EtatPermission;
    reponseDemande: EtatPermission;
    echecs: Set<string>;
  }

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let dernier = 0;
  const horodatage = () => {
    dernier = Math.max(Date.now(), dernier + 1);
    return dernier;
  };
  const erreur = (nom: string, message: string) => new DOMException(message, nom);

  function verifierNom(nom: string) {
    if (nom === '' || nom === '.' || nom === '..' || nom.includes('/') || nom.includes('\\')) {
      throw new TypeError(`Nom invalide : ${nom}`);
    }
  }

  function marquerSupprime(n: NoeudF | NoeudD) {
    n.supprime = true;
    if (n.kind === 'directory') n.enfants.forEach(marquerSupprime);
  }

  function fichier(ctx: Contexte, noeud: NoeudF, nom: string, chemin: string): FichierFsa {
    const vivant = () => {
      if (noeud.supprime) throw erreur('NotFoundError', `${chemin} n’existe plus`);
    };
    return {
      kind: 'file',
      name: nom,
      async getFile(): Promise<ContenuFichierFsa> {
        if (ctx.permission !== 'granted') throw erreur('NotAllowedError', 'Permission refusée');
        vivant();
        const data = noeud.data.slice();
        return {
          lastModified: noeud.lastModified,
          async text() {
            return dec.decode(data);
          },
          async arrayBuffer() {
            return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
          },
        };
      },
      async createWritable(): Promise<FluxEcritureFsa> {
        if (ctx.permission !== 'granted') throw erreur('NotAllowedError', 'Permission refusée');
        vivant();
        let tampon = new Uint8Array(0);
        let ferme = false;
        return {
          async write(d) {
            if (ferme) throw erreur('InvalidStateError', 'Flux fermé');
            if (ctx.echecs.has(chemin)) throw erreur('NoModificationAllowedError', 'Échec simulé');
            const ajout = typeof d === 'string' ? enc.encode(d) : d;
            const suite = new Uint8Array(tampon.length + ajout.length);
            suite.set(tampon);
            suite.set(ajout, tampon.length);
            tampon = suite;
          },
          async close() {
            if (ferme) throw erreur('InvalidStateError', 'Flux fermé');
            ferme = true;
            vivant();
            noeud.data = tampon;
            noeud.lastModified = horodatage();
          },
          async abort() {
            ferme = true;
          },
        };
      },
    };
  }

  function repertoire(ctx: Contexte, noeud: NoeudD, nom: string, chemin: string): RepertoireFsa {
    const sous = (n: string) => (chemin ? `${chemin}/${n}` : n);
    const acces = () => {
      if (ctx.permission !== 'granted') throw erreur('NotAllowedError', 'Permission refusée');
      if (noeud.supprime) throw erreur('NotFoundError', `${chemin} n’existe plus`);
    };
    return {
      kind: 'directory',
      name: nom,
      async getDirectoryHandle(n, options) {
        acces();
        verifierNom(n);
        let e = noeud.enfants.get(n);
        if (!e) {
          if (!options?.create) throw erreur('NotFoundError', `${sous(n)} introuvable`);
          e = { kind: 'directory', enfants: new Map(), supprime: false };
          noeud.enfants.set(n, e);
        }
        if (e.kind !== 'directory') throw erreur('TypeMismatchError', `${sous(n)} est un fichier`);
        return repertoire(ctx, e, n, sous(n));
      },
      async getFileHandle(n, options) {
        acces();
        verifierNom(n);
        let e = noeud.enfants.get(n);
        if (!e) {
          if (!options?.create) throw erreur('NotFoundError', `${sous(n)} introuvable`);
          e = { kind: 'file', data: new Uint8Array(0), lastModified: horodatage(), supprime: false };
          noeud.enfants.set(n, e);
        }
        if (e.kind !== 'file') throw erreur('TypeMismatchError', `${sous(n)} est un dossier`);
        return fichier(ctx, e, n, sous(n));
      },
      async removeEntry(n, options) {
        acces();
        verifierNom(n);
        const e = noeud.enfants.get(n);
        if (!e) throw erreur('NotFoundError', `${sous(n)} introuvable`);
        if (e.kind === 'directory' && e.enfants.size > 0 && !options?.recursive) {
          throw erreur('InvalidModificationError', `${sous(n)} n’est pas vide`);
        }
        noeud.enfants.delete(n);
        marquerSupprime(e);
      },
      values() {
        acces();
        const entrees = [...noeud.enfants.entries()];
        return (async function* () {
          for (const [n, e] of entrees) {
            yield e.kind === 'file' ? fichier(ctx, e, n, sous(n)) : repertoire(ctx, e, n, sous(n));
          }
        })();
      },
      async queryPermission() {
        return ctx.permission;
      },
      async requestPermission() {
        if (ctx.permission !== 'granted') ctx.permission = ctx.reponseDemande;
        return ctx.permission;
      },
    };
  }

  return {
    creerRacine(options: OptionsFauxDossier = {}): FauxDossier {
      const ctx: Contexte = {
        permission: options.permission ?? 'granted',
        reponseDemande: options.reponseDemande ?? 'granted',
        echecs: new Set(),
      };
      const noeud: NoeudD = { kind: 'directory', enfants: new Map(), supprime: false };
      for (const [chemin, texte] of Object.entries(options.fichiers ?? {})) {
        const segments = chemin.split('/');
        const nomFichier = segments.pop() as string;
        let d = noeud;
        for (const s of segments) {
          let e = d.enfants.get(s);
          if (!e) {
            e = { kind: 'directory', enfants: new Map(), supprime: false };
            d.enfants.set(s, e);
          }
          if (e.kind !== 'directory') throw new Error(`${s} est un fichier`);
          d = e;
        }
        d.enfants.set(nomFichier, { kind: 'file', data: enc.encode(texte), lastModified: horodatage(), supprime: false });
      }
      const base = repertoire(ctx, noeud, options.nom ?? 'Application', '');
      const identite = options.identite ?? 'faux-root';
      const parcourir = (d: NoeudD, prefixe: string, rappel: (chemin: string, n: NoeudF | NoeudD) => void) => {
        d.enfants.forEach((e, n) => {
          const chemin = prefixe ? `${prefixe}/${n}` : n;
          rappel(chemin, e);
          if (e.kind === 'directory') parcourir(e, chemin, rappel);
        });
      };
      return Object.assign(base, {
        __identite: identite,
        async isSameEntry(autre: RepertoireFsa) {
          return (autre as FauxDossier).__identite === identite;
        },
        instantane() {
          const r: Record<string, string> = {};
          parcourir(noeud, '', (c, e) => {
            if (e.kind === 'file') r[c] = dec.decode(e.data);
          });
          return r;
        },
        dossiers() {
          const r: string[] = [];
          parcourir(noeud, '', (c, e) => {
            if (e.kind === 'directory') r.push(c);
          });
          return r.sort();
        },
        definirPermission(etat: EtatPermission) {
          ctx.permission = etat;
        },
        faireEchouerEcriture(chemin: string) {
          ctx.echecs.add(chemin);
        },
      });
    },
  };
}
