import { estRepertoireFsa, type RepertoireFsa } from './fsaAdapter';

/**
 * Mémoire locale du poste (IndexedDB) : handle du dossier de l’application et préférences.
 * IndexedDB peut être absent, bloqué (navigation privée, stratégie d'entreprise) ou refuser une valeur :
 * chaque opération est protégée et se replie sur « rien de mémorisé » sans erreur visible.
 */
export interface MagasinCleValeur {
  lire(cle: string): Promise<unknown>;
  ecrire(cle: string, valeur: unknown): Promise<void>;
  supprimer(cle: string): Promise<void>;
}

const NOM_BASE = 'socle';
const NOM_TABLE = 'poste';

function promesse<T>(requete: IDBRequest<T>): Promise<T> {
  return new Promise((resoudre, rejeter) => {
    requete.onsuccess = () => resoudre(requete.result);
    requete.onerror = () => rejeter(requete.error ?? new Error('Erreur IndexedDB'));
  });
}

/** Magasin IndexedDB (base `socle`, table `poste`). */
export function magasinIndexedDb(fabrique: IDBFactory | undefined = globalThis.indexedDB): MagasinCleValeur {
  let base: Promise<IDBDatabase> | null = null;
  const ouvrir = (): Promise<IDBDatabase> => {
    if (!fabrique) return Promise.reject(new Error('IndexedDB indisponible'));
    if (!base) {
      base = new Promise<IDBDatabase>((resoudre, rejeter) => {
        const requete = fabrique.open(NOM_BASE, 1);
        requete.onupgradeneeded = () => {
          if (!requete.result.objectStoreNames.contains(NOM_TABLE)) requete.result.createObjectStore(NOM_TABLE);
        };
        requete.onsuccess = () => resoudre(requete.result);
        requete.onerror = () => rejeter(requete.error ?? new Error('IndexedDB inaccessible'));
        requete.onblocked = () => rejeter(new Error('IndexedDB bloqué'));
      });
      base.catch(() => {
        base = null;
      });
    }
    return base;
  };
  const table = async (mode: IDBTransactionMode) => (await ouvrir()).transaction(NOM_TABLE, mode).objectStore(NOM_TABLE);
  return {
    async lire(cle) {
      return promesse((await table('readonly')).get(cle));
    },
    async ecrire(cle, valeur) {
      await promesse((await table('readwrite')).put(valeur, cle));
    },
    async supprimer(cle) {
      await promesse((await table('readwrite')).delete(cle));
    },
  };
}

/** Magasin en mémoire (tests). */
export function magasinMemoire(initial: Record<string, unknown> = {}): MagasinCleValeur & { contenu: Map<string, unknown> } {
  const contenu = new Map<string, unknown>(Object.entries(initial));
  return {
    contenu,
    async lire(cle) {
      return contenu.get(cle);
    },
    async ecrire(cle, valeur) {
      contenu.set(cle, valeur);
    },
    async supprimer(cle) {
      contenu.delete(cle);
    },
  };
}

const CLE_RACINE = 'racine';
const PREFIXE_PREFERENCE = 'pref:';

/** Valeur de préférence : simple et clonable. */
export type ValeurPreference = string | number | boolean | null;

/** Accès typé et sans erreur à la mémoire du poste. */
export class HandleStore {
  constructor(private readonly magasin: MagasinCleValeur = magasinIndexedDb()) {}

  /** Handle du dossier de l’application mémorisé, `null` si aucun (ou illisible). */
  async lireRacine(): Promise<RepertoireFsa | null> {
    try {
      const valeur = await this.magasin.lire(CLE_RACINE);
      return estRepertoireFsa(valeur) ? valeur : null;
    } catch {
      return null;
    }
  }

  /** Mémorise le handle ; `false` si le navigateur refuse (le dossier sera redemandé au prochain lancement). */
  async memoriserRacine(racine: RepertoireFsa): Promise<boolean> {
    try {
      await this.magasin.ecrire(CLE_RACINE, racine);
      return true;
    } catch {
      return false;
    }
  }

  async oublierRacine(): Promise<void> {
    try {
      await this.magasin.supprimer(CLE_RACINE);
    } catch {
      // Rien de mémorisé : rien à oublier.
    }
  }

  async lirePreference(cle: string): Promise<ValeurPreference | undefined> {
    try {
      const v = await this.magasin.lire(PREFIXE_PREFERENCE + cle);
      return v === null || ['string', 'number', 'boolean'].includes(typeof v) ? (v as ValeurPreference) : undefined;
    } catch {
      return undefined;
    }
  }

  async ecrirePreference(cle: string, valeur: ValeurPreference): Promise<boolean> {
    try {
      await this.magasin.ecrire(PREFIXE_PREFERENCE + cle, valeur);
      return true;
    } catch {
      return false;
    }
  }
}
