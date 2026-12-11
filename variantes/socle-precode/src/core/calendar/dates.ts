/**
 * Outils de dates ISO `YYYY-MM-DD` (calcul en UTC, jamais `new Date('YYYY-MM-DD')` en heure locale).
 * Dates valides : années 2000 à 2099 (BUSINESS_RULES §1) ; une date hors plage est signalée, jamais interprétée.
 */
import { addDays, estOuvre, parseISO, type OptionsCalendrier } from './holidays';

const JOUR_MS = 86_400_000;
const RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date calendaire réelle `YYYY-MM-DD` comprise entre 2000 et 2099. */
export function estDateValide(valeur: string | null | undefined): valeur is string {
  if (typeof valeur !== 'string') return false;
  const m = RE_DATE.exec(valeur);
  if (!m) return false;
  const a = Number(m[1]);
  const mo = Number(m[2]);
  const j = Number(m[3]);
  if (a < 2000 || a > 2099 || mo < 1 || mo > 12 || j < 1) return false;
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCMonth() === mo - 1 && d.getUTCDate() === j;
}

/** Nombre de jours calendaires de `debut` à `fin` (négatif si `fin` précède `debut`). */
export function ecartJours(debut: string, fin: string): number {
  return Math.round((parseISO(fin).getTime() - parseISO(debut).getTime()) / JOUR_MS);
}

/** Jour ISO de la semaine : 1 = lundi … 7 = dimanche. */
export function jourSemaineIso(iso: string): number {
  const j = parseISO(iso).getUTCDay();
  return j === 0 ? 7 : j;
}

/** Date (`YYYY-MM-DD`) d'une date ou d'un horodatage ISO (partie date UTC) ; `null` si illisible. */
export function dateDe(valeur: string | null | undefined): string | null {
  if (typeof valeur !== 'string') return null;
  const d = valeur.slice(0, 10);
  return estDateValide(d) ? d : null;
}

/** Liste des jours ouvrés entre deux dates incluses (vide si `fin` < `debut`). */
export function listeJoursOuvres(debut: string, fin: string, options: OptionsCalendrier = {}): string[] {
  const jours: string[] = [];
  if (fin < debut) return jours;
  for (let d = debut; d <= fin; d = addDays(d, 1)) if (estOuvre(d, options)) jours.push(d);
  return jours;
}

/** Dernier jour ouvré ≤ `iso`. */
export function jourOuvrePrecedentOuEgal(iso: string, options: OptionsCalendrier = {}): string {
  let d = iso;
  while (!estOuvre(d, options)) d = addDays(d, -1);
  return d;
}

/** Premier jour ouvré > `iso`. */
export function jourOuvreSuivant(iso: string, options: OptionsCalendrier = {}): string {
  let d = addDays(iso, 1);
  while (!estOuvre(d, options)) d = addDays(d, 1);
  return d;
}
