import type ExcelJS from 'exceljs';
import { normaliser } from '@core/domain/normaliser';
import { texteCellule } from './lireClasseur';

export interface EntetesDetectees {
  ligne: number;
  colonnes: Map<string, number>;
  libellesColonnes: Readonly<Record<number, string>>;
  inconnues: string[];
  manquantes: string[];
}

export type CorrespondancesColonnes = Readonly<Record<string, number | null>>;

export const cleEntete = (valeur: string) =>
  normaliser(valeur)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Trouve la ligne d'en-tête (parmi les `lignesMax` premières) et la colonne de chaque champ, d'après les alias
 * du module (`{ champ: ['titre', 'autre titre'] }`, comparés sans accents ni ponctuation).
 */
export function detecterEntetes(
  feuille: ExcelJS.Worksheet,
  obligatoires: readonly string[],
  aliases: Readonly<Record<string, readonly string[]>>,
  lignesMax = 10,
): EntetesDetectees {
  let meilleur: EntetesDetectees = { ligne: 0, colonnes: new Map(), libellesColonnes: {}, inconnues: [], manquantes: [...obligatoires] };
  for (let ligne = 1; ligne <= Math.min(lignesMax, feuille.rowCount); ligne += 1) {
    const colonnes = new Map<string, number>();
    const libellesColonnes: Record<number, string> = {};
    const inconnues: string[] = [];
    feuille.getRow(ligne).eachCell({ includeEmpty: false }, (cellule, colonne) => {
      const libelle = texteCellule(cellule);
      const titre = cleEntete(libelle);
      if (!titre) return;
      libellesColonnes[colonne] = libelle;
      const cle = Object.entries(aliases).find(([, candidats]) => candidats.some((candidat) => cleEntete(candidat) === titre))?.[0];
      if (cle) colonnes.set(cle, colonne);
      else inconnues.push(libelle);
    });
    const manquantes = obligatoires.filter((cle) => !colonnes.has(cle));
    if (manquantes.length < meilleur.manquantes.length) meilleur = { ligne, colonnes, libellesColonnes, inconnues, manquantes };
    if (manquantes.length === 0) return (meilleur = { ligne, colonnes, libellesColonnes, inconnues, manquantes });
  }
  return meilleur;
}

/** Applique les choix de colonnes d'un modèle d'import, sans modifier la feuille source. */
export function appliquerCorrespondances(
  feuille: ExcelJS.Worksheet,
  detection: EntetesDetectees,
  obligatoires: readonly string[],
  correspondances: CorrespondancesColonnes = {},
): EntetesDetectees {
  const colonnes = new Map(detection.colonnes);
  for (const [champ, colonne] of Object.entries(correspondances)) {
    if (colonne === null) colonnes.delete(champ);
    else if (Number.isInteger(colonne) && colonne > 0 && colonne <= feuille.columnCount) colonnes.set(champ, colonne);
  }
  return {
    ...detection,
    colonnes,
    manquantes: obligatoires.filter((champ) => !colonnes.has(champ)),
  };
}
