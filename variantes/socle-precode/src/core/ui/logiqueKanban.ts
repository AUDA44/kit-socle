/** Logique pure du tableau Kanban : placement des cartes, limites (WIP), voisinage et décision de déplacement. */

export interface ColonneKanban {
  id: string;
  titre: string;
  /** Limite de cartes en cours (WIP) ; absente = illimité. */
  limite?: number;
}

export type EtatLimite = 'aucune' | 'ok' | 'atteinte' | 'depassee';

export interface CartesPlacees<T> {
  /** Cartes de chaque colonne, dans l'ordre d'origine. Toutes les colonnes sont présentes (liste vide si besoin). */
  parColonne: Record<string, T[]>;
  /** Cartes dont la colonne est inconnue : elles ne sont affichées nulle part. */
  orphelines: T[];
}

/** Répartit les cartes dans les colonnes selon `colonneDe`, en conservant l'ordre d'origine. */
export function placerCartes<T>(
  colonnes: ReadonlyArray<Pick<ColonneKanban, 'id'>>,
  cartes: readonly T[],
  colonneDe: (carte: T) => string,
): CartesPlacees<T> {
  const parColonne: Record<string, T[]> = {};
  for (const c of colonnes) parColonne[c.id] = [];
  const orphelines: T[] = [];
  for (const carte of cartes) {
    const liste = parColonne[colonneDe(carte)];
    if (liste) liste.push(carte);
    else orphelines.push(carte);
  }
  return { parColonne, orphelines };
}

/** Situation d'une colonne par rapport à sa limite (une limite ≤ 0 ou non numérique est ignorée). */
export function etatLimite(nombre: number, limite: number | undefined): EtatLimite {
  if (limite === undefined || !Number.isFinite(limite) || limite <= 0) return 'aucune';
  if (nombre > limite) return 'depassee';
  return nombre === limite ? 'atteinte' : 'ok';
}

/** Compteur visible : « 3 » ou « 3 / 5 ». */
export function libelleCompteur(nombre: number, limite: number | undefined): string {
  return etatLimite(nombre, limite) === 'aucune' ? String(nombre) : `${nombre} / ${limite}`;
}

/** Compteur pour les lecteurs d'écran : « 3 cartes, limite 2 dépassée ». */
export function libelleCompteurAccessible(nombre: number, limite: number | undefined): string {
  const base = `${nombre} ${nombre > 1 ? 'cartes' : 'carte'}`;
  switch (etatLimite(nombre, limite)) {
    case 'aucune':
      return base;
    case 'depassee':
      return `${base}, limite de ${limite} dépassée`;
    case 'atteinte':
      return `${base}, limite de ${limite} atteinte`;
    default:
      return `${base} sur une limite de ${limite}`;
  }
}

/** Identifiant de la colonne voisine (`-1` gauche, `1` droite) ; `null` au bord du tableau ou si la colonne est inconnue. */
export function colonneVoisine(colonnes: ReadonlyArray<Pick<ColonneKanban, 'id'>>, idCourant: string, sens: -1 | 1): string | null {
  const i = colonnes.findIndex((c) => c.id === idCourant);
  if (i < 0) return null;
  return colonnes[i + sens]?.id ?? null;
}

/** Annonce vocale d'un déplacement réussi. */
export function messageDeplacement(libelleCarte: string, titreColonne: string): string {
  return `Carte ${libelleCarte} déplacée vers ${titreColonne}`;
}

export type DecisionDeplacement = { type: 'aucun' } | { type: 'refus'; message: string } | { type: 'deplacer'; vers: string };

/**
 * Décide d'un déplacement : rien si la carte est déjà dans la colonne cible, refus (avec message) si `peutDeplacer`
 * en donne un, sinon déplacement.
 */
export function decider<T>(
  carte: T,
  de: string,
  vers: string,
  peutDeplacer?: (carte: T, vers: string) => string | null,
): DecisionDeplacement {
  if (de === vers) return { type: 'aucun' };
  const refus = peutDeplacer?.(carte, vers);
  if (refus) return { type: 'refus', message: refus };
  return { type: 'deplacer', vers };
}
