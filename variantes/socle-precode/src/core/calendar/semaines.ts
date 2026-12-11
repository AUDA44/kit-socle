/**
 * Semaines ISO 8601 (lundi → dimanche, semaine 1 = celle du premier jeudi de l'année), calcul en UTC.
 */
import { addDays, parseISO } from './holidays';

const JOUR_MS = 86_400_000;

export interface SemaineIso {
  /** Année ISO (peut différer de l'année civile en début ou fin d'année). */
  annee: number;
  /** Numéro de semaine, 1 à 53. */
  semaine: number;
}

/** Semaine ISO d'une date `YYYY-MM-DD`. */
export function semaineIso(iso: string): SemaineIso {
  const d = parseISO(iso);
  const rang = (d.getUTCDay() + 6) % 7; // lundi = 0
  const jeudi = new Date(d.getTime() + (3 - rang) * JOUR_MS);
  const annee = jeudi.getUTCFullYear();
  const premierJanvier = Date.UTC(annee, 0, 1);
  return { annee, semaine: 1 + Math.floor((jeudi.getTime() - premierJanvier) / JOUR_MS / 7) };
}

/** Clé triable d'une semaine ISO : `2026-S43`. */
export function cleSemaineIso(iso: string): string {
  const { annee, semaine } = semaineIso(iso);
  return `${annee}-S${String(semaine).padStart(2, '0')}`;
}

/** Lundi de la semaine ISO d'une date. */
export function lundiSemaine(iso: string): string {
  const rang = (parseISO(iso).getUTCDay() + 6) % 7;
  return addDays(iso, -rang);
}

/** Libellé court d'une semaine ISO : `S43`. */
export function libelleSemaine(iso: string): string {
  return `S${String(semaineIso(iso).semaine).padStart(2, '0')}`;
}

/** Lundis de `n` semaines consécutives à partir de la semaine de `depuis`. */
export function semainesConsecutives(depuis: string, n: number): string[] {
  const premier = lundiSemaine(depuis);
  return Array.from({ length: Math.max(0, Math.trunc(n)) }, (_, i) => addDays(premier, 7 * i));
}
