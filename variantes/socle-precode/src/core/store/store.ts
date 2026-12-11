/**
 * Store racine (zustand) : chaque module y enregistre sa tranche (`enregistrerSlice`) au lieu d'un store global figé.
 * Les données métier restent lues et écrites par le dépôt ; le store ne tient que l'état d'interface et les lectures publiées.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';

export type EtatRacine = Readonly<Record<string, unknown>>;

export interface Slice<T> {
  nom: string;
  lire(): T;
  modifier(modification: (etat: T) => T): void;
  /** Renvoie la fonction de désabonnement. */
  abonner(rappel: (etat: T) => void): () => void;
}

export interface StoreRacine {
  api: StoreApi<EtatRacine>;
  enregistrerSlice<T>(nom: string, initial: T): Slice<T>;
  slices(): string[];
}

export function creerStoreRacine(): StoreRacine {
  const api = createStore<EtatRacine>(() => ({}));
  const valeurs = new Map<string, unknown>();
  return {
    api,
    enregistrerSlice<T>(nom: string, initial: T): Slice<T> {
      if (valeurs.has(nom)) throw new Error(`Tranche « ${nom} » déjà enregistrée dans le store.`);
      let courant: T = initial;
      valeurs.set(nom, courant);
      api.setState({ [nom]: courant });
      return {
        nom,
        lire: () => courant,
        modifier(modification) {
          const suivant = modification(courant);
          if (Object.is(suivant, courant)) return;
          courant = suivant;
          valeurs.set(nom, courant);
          api.setState({ [nom]: courant });
        },
        abonner(rappel) {
          return api.subscribe((etat, precedent) => {
            if (!Object.is(etat[nom], precedent[nom])) rappel(courant);
          });
        },
      };
    },
    slices: () => [...valeurs.keys()],
  };
}

/** Store de l'application. */
export const storeRacine: StoreRacine = creerStoreRacine();
