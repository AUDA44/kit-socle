/**
 * Identité de la session qui écrit : utilisateur, poste, session (verrous, journal, `updatedBy`).
 */
import { idAleatoire } from '@core/domain/ids';

export interface Identite {
  /** Login (`h.martin`), écrit dans le journal et `updatedBy`. */
  user: string;
  /** Nom affichable (« Hugo M. »), écrit dans les verrous pour les messages. */
  nom: string;
  /** Poste de travail (« PC-0423 » ou identifiant mémorisé du navigateur). */
  poste: string;
  /** Identifiant unique de l'onglet (une session par chargement de page). */
  session: string;
}

/** Clé `localStorage` de l'identifiant du poste. */
export const CLE_POSTE = 'socle.poste';

type StockageLocal = Pick<Storage, 'getItem' | 'setItem'>;

function stockageLocal(): StockageLocal | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Identifiant du poste : le navigateur ne donne pas le nom de l'ordinateur, on tire donc une fois
 * un identifiant « Poste-xxxx » mémorisé dans `localStorage` (même valeur pour tous les onglets du poste).
 */
export function identifiantPoste(stockage: StockageLocal | null = stockageLocal()): string {
  try {
    const existant = stockage?.getItem(CLE_POSTE);
    if (existant) return existant;
    const nouveau = `Poste-${idAleatoire('p').slice(2, 6).toUpperCase()}`;
    stockage?.setItem(CLE_POSTE, nouveau);
    return nouveau;
  } catch {
    return `Poste-${idAleatoire('p').slice(2, 6).toUpperCase()}`;
  }
}

/** Identifiant de session (un par onglet). */
export function nouvelleSession(): string {
  return idAleatoire('s');
}

/** Identité complète pour un utilisateur sur ce poste. */
export function creerIdentite(user: string, nom: string, poste: string = identifiantPoste()): Identite {
  return { user, nom, poste, session: nouvelleSession() };
}

/** « Hugo Martin » → « Hugo M. » ; un seul mot est conservé tel quel. */
export function nomCourt(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length < 2) return mots[0] ?? nom;
  const dernier = mots[mots.length - 1] as string;
  if (/^[A-ZÀ-Ý]\.$/.test(dernier)) return mots.join(' ');
  return `${mots.slice(0, -1).join(' ')} ${dernier.charAt(0).toUpperCase()}.`;
}
