/** Logique pure du calendrier mensuel : grille française (lundi → dimanche), navigation et événements par jour. */
import type { NomIcone } from './Icon';
import { addDays, estFerie, estWeekend, isoUTC, parseISO, type OptionsCalendrier } from '@core/calendar/holidays';
import { ecartJours, estDateValide } from '@core/calendar/dates';
import { lundiSemaine, semaineIso } from '@core/calendar/semaines';

export type TonEvenement = 'neutre' | 'accent' | 'succes' | 'avertissement' | 'danger' | 'info';

export interface EvenementCalendrier {
  id: string;
  /** Premier jour (`YYYY-MM-DD`). */
  date: string;
  /** Dernier jour inclus ; absent = événement d'un seul jour. */
  dateFin?: string;
  libelle: string;
  ton?: TonEvenement;
  /** Icône devant le libellé (ex. signal de retard), toujours doublée du texte. */
  icone?: NomIcone;
  /** Libellé complet lu par les lecteurs d'écran et en info-bulle (défaut : `libelle`). */
  libelleComplet?: string;
}

export interface JourGrille {
  date: string;
  /** Numéro du jour dans son mois. */
  jour: number;
  /** Faux pour les jours débordants des mois voisins. */
  dansMois: boolean;
  weekend: boolean;
  ferie: boolean;
  /** Ni week-end ni jour férié. */
  ouvre: boolean;
}

export interface SemaineGrille {
  /** Numéro de semaine ISO. */
  numero: number;
  lundi: string;
  jours: JourGrille[];
}

export const NOMS_MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

export const NOMS_JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Date du jour dans le fuseau local, au format ISO. */
export function aujourdhuiLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Premier jour du mois d'une date. */
export function debutMois(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/** Dernier jour du mois d'une date. */
export function finMois(iso: string): string {
  const d = parseISO(debutMois(iso));
  return isoUTC(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/**
 * Décale d'`n` mois en gardant le quantième, ramené au dernier jour si le mois d'arrivée est plus court
 * (31 janvier + 1 mois = 28 ou 29 février). Renvoie la date d'origine si le résultat sort de 2000-2099.
 */
export function ajouterMois(iso: string, n: number): string {
  const d = parseISO(iso);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + n;
  const annee = Math.floor(total / 12);
  const mois = total - annee * 12;
  const dernier = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const resultat = `${annee}-${pad(mois + 1)}-${pad(Math.min(d.getUTCDate(), dernier))}`;
  return estDateValide(resultat) ? resultat : iso;
}

/** Libellé « novembre 2026 ». */
export function libelleMois(iso: string): string {
  const d = parseISO(iso);
  return `${NOMS_MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Libellé complet « samedi 21 novembre 2026 ». */
export function libelleJour(iso: string): string {
  const d = parseISO(iso);
  const rang = (d.getUTCDay() + 6) % 7;
  return `${NOMS_JOURS[rang]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${NOMS_MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * Grille du mois de `iso` : de la semaine du 1er au dimanche de la semaine du dernier jour (4 à 6 semaines),
 * avec les jours débordants des mois voisins.
 */
export function grilleMois(iso: string, options: OptionsCalendrier = {}): SemaineGrille[] {
  const premier = debutMois(iso);
  const dernier = finMois(iso);
  const mois = premier.slice(0, 7);
  const semaines: SemaineGrille[] = [];
  for (let lundi = lundiSemaine(premier); lundi <= dernier; lundi = addDays(lundi, 7)) {
    const jours: JourGrille[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(lundi, i);
      const weekend = estWeekend(date);
      const ferie = estFerie(date, options);
      jours.push({ date, jour: Number(date.slice(8, 10)), dansMois: date.startsWith(mois), weekend, ferie, ouvre: !weekend && !ferie });
    }
    semaines.push({ numero: semaineIso(lundi).semaine, lundi, jours });
  }
  return semaines;
}

/** Les jours de la grille, à plat. */
export function joursDeGrille(semaines: readonly SemaineGrille[]): string[] {
  return semaines.flatMap((s) => s.jours.map((j) => j.date));
}

/** Dernier jour effectif d'un événement : `dateFin` si valide et non antérieure au début, sinon le jour de début. */
export function finEvenement(evt: Pick<EvenementCalendrier, 'date' | 'dateFin'>): string {
  return evt.dateFin && estDateValide(evt.dateFin) && evt.dateFin >= evt.date ? evt.dateFin : evt.date;
}

/**
 * Répartit les événements sur les jours affichés : un événement de plusieurs jours apparaît sur chacun.
 * Les événements à date invalide sont ignorés. Tri : début, puis durée décroissante, puis libellé.
 */
export function evenementsParJour(
  evenements: readonly EvenementCalendrier[],
  jours: readonly string[],
): Record<string, EvenementCalendrier[]> {
  const resultat: Record<string, EvenementCalendrier[]> = {};
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (premier === undefined || dernier === undefined) return resultat;
  for (const j of jours) resultat[j] = [];
  const tries = evenements
    .filter((e) => estDateValide(e.date))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      const duree = ecartJours(b.date, finEvenement(b)) - ecartJours(a.date, finEvenement(a));
      return duree !== 0 ? duree : a.libelle.localeCompare(b.libelle, 'fr');
    });
  for (const e of tries) {
    const debut = e.date < premier ? premier : e.date;
    const fin = finEvenement(e) > dernier ? dernier : finEvenement(e);
    for (let d = debut; d <= fin; d = addDays(d, 1)) resultat[d]?.push(e);
  }
  return resultat;
}

/** Garde `max` événements visibles ; le reste est résumé en « +N autres ». */
export function limiterEvenements<E>(evenements: readonly E[], max: number): { visibles: E[]; restants: number } {
  const n = Math.max(0, Math.trunc(max));
  return { visibles: evenements.slice(0, n), restants: Math.max(0, evenements.length - n) };
}

export function libelleAutres(restants: number): string {
  return `+${restants} ${restants > 1 ? 'autres' : 'autre'}`;
}

/** Libellé d'un événement pour les lecteurs d'écran, avec sa période s'il dure plusieurs jours. */
export function libelleEvenementAccessible(evt: EvenementCalendrier): string {
  const fin = finEvenement(evt);
  const texte = evt.libelleComplet ?? evt.libelle;
  return fin === evt.date ? texte : `${texte}, du ${libelleJour(evt.date)} au ${libelleJour(fin)}`;
}

export type ToucheGrille = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End' | 'PageUp' | 'PageDown';

/**
 * Jour cible d'une touche de navigation dans la grille : flèches (jour, semaine), Début/Fin (lundi/dimanche de la semaine),
 * PageUp/PageDown (mois précédent/suivant). `null` pour une autre touche ou si la cible sort de 2000-2099.
 */
export function deplacerFocus(iso: string, touche: string): string | null {
  let cible: string;
  switch (touche) {
    case 'ArrowLeft':
      cible = addDays(iso, -1);
      break;
    case 'ArrowRight':
      cible = addDays(iso, 1);
      break;
    case 'ArrowUp':
      cible = addDays(iso, -7);
      break;
    case 'ArrowDown':
      cible = addDays(iso, 7);
      break;
    case 'Home':
      cible = lundiSemaine(iso);
      break;
    case 'End':
      cible = addDays(lundiSemaine(iso), 6);
      break;
    case 'PageUp':
      cible = ajouterMois(iso, -1);
      break;
    case 'PageDown':
      cible = ajouterMois(iso, 1);
      break;
    default:
      return null;
  }
  return estDateValide(cible) ? cible : null;
}
