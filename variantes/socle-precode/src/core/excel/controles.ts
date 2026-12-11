export type NiveauControle = 'erreur' | 'avertissement' | 'information';
export class ErreurControleImport extends Error {}

export interface ControleImport {
  code: string;
  niveau: NiveauControle;
  message: string;
  feuille: string;
  ligne: number | null;
  champ: string | null;
  valeur: string | null;
  action: string;
  cleRapprochement?: string;
  candidats?: readonly { id: string; libelle: string }[];
}

export function creerControle(
  code: string,
  niveau: NiveauControle,
  message: string,
  feuille: string,
  ligne: number | null,
  champ: string | null,
  valeur: string | null,
  action: string,
): ControleImport {
  return { code, niveau, message, feuille, ligne, champ, valeur, action };
}
