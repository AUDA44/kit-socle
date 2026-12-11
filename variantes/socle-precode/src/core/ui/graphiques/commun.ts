import { useCallback, useState } from 'react';

/** Série d'un graphique : `cle` est le nom du champ dans les données. */
export interface SerieGraphique {
  cle: string;
  libelle: string;
  /** Couleur CSS (variable du thème de préférence) ; sinon la palette par rang. */
  couleur?: string;
  trait?: 'plein' | 'pointille';
}

export type DonneeGraphique = Record<string, string | number | null | undefined>;

/** Élément choisi par un clic sur le graphique (sert de filtre). */
export interface SelectionGraphique {
  categorie: string;
  serie?: string;
  valeur: number | null;
  donnee?: DonneeGraphique;
}

export interface TailleFixe {
  largeur: number;
  hauteur: number;
}

export interface PropsGraphiqueCommunes {
  /** Titre accessible (légende de la figure). */
  titre: string;
  /** Masque le titre à l'écran (il reste lu par les lecteurs d'écran). */
  titreMasque?: boolean;
  hauteur?: number;
  /** Dimensions fixes (tests ou impression) au lieu du `ResponsiveContainer`. */
  taille?: TailleFixe;
  messageVide?: string;
  unite?: string;
  formatValeur?: (valeur: number) => string;
  onSelection?: (selection: SelectionGraphique) => void;
  className?: string;
  'data-testid'?: string;
}

/** Gère les séries masquées par un clic sur la légende. */
export function useSeriesMasquees() {
  const [masquees, setMasquees] = useState<ReadonlySet<string>>(new Set());
  const basculer = useCallback((cle: string) => {
    setMasquees((actuel) => {
      const suivant = new Set(actuel);
      if (suivant.has(cle)) suivant.delete(cle);
      else suivant.add(cle);
      return suivant;
    });
  }, []);
  return { masquees, basculer };
}

export function nombreOuNull(valeur: unknown): number | null {
  return typeof valeur === 'number' && Number.isFinite(valeur) ? valeur : null;
}
