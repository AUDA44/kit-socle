/**
 * Bus d'événements typé et synchrone entre modules. Chaque module complète `EventMap` dans son `events.ts` :
 * `declare module '@core/events/bus' { interface EventMap { 'tickets/statut-change': {...} } }`.
 */

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- interface vide complétée par augmentation dans les modules
export interface EventMap {}

export type NomEvenement = keyof EventMap & string;

export type Abonne<N extends NomEvenement> = (charge: EventMap[N]) => void;

export interface BusEvenements {
  publier<N extends NomEvenement>(nom: N, charge: EventMap[N]): void;
  /** Renvoie la fonction de désabonnement. */
  abonner<N extends NomEvenement>(nom: N, abonne: Abonne<N>): () => void;
}

/** Crée un bus ; l'erreur d'un abonné n'empêche pas les suivants d'être notifiés. */
export function creerBus(surErreur: (erreur: unknown, nom: string) => void = (e) => console.error(e)): BusEvenements {
  const abonnes = new Map<string, Set<(charge: never) => void>>();
  return {
    publier(nom, charge) {
      for (const abonne of [...(abonnes.get(nom) ?? [])]) {
        try {
          (abonne as (c: typeof charge) => void)(charge);
        } catch (erreur) {
          surErreur(erreur, nom);
        }
      }
    },
    abonner(nom, abonne) {
      const liste = abonnes.get(nom) ?? new Set();
      liste.add(abonne as (charge: never) => void);
      abonnes.set(nom, liste);
      return () => {
        liste.delete(abonne as (charge: never) => void);
      };
    },
  };
}

/** Bus de l'application. */
export const bus: BusEvenements = creerBus();
