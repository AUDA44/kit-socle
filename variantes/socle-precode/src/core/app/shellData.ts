import { parseISO } from '@core/calendar/holidays';

export type EtatSynchro = 'ok' | 'attente' | 'erreur' | 'demo';

export interface ProjetMenu {
  code: string;
  nom: string;
}

export interface DonneesShell {
  projet: ProjetMenu;
  /** Projets accessibles à l'utilisateur (sélecteur du menu). */
  projets: ProjetMenu[];
  synchro: { etat: EtatSynchro; libelle: string };
  /** `login` : identifiant du compte, pour mémoriser ses préférences d'affichage sur le poste (sections pliées du menu). */
  utilisateur: { nom: string; role: string; login?: string } | null;
  /** Date du jour au format ISO `YYYY-MM-DD`. */
  aujourdHui: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Date du jour locale au format ISO. */
export function isoAujourdhui(maintenant: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`;
}

/** `today` s'il est une date ISO valide, sinon null. */
function dateSimulee(today: string | undefined): string | null {
  if (today && ISO.test(today)) {
    const d = parseISO(today);
    if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === today) return today;
  }
  return null;
}

/** Date du jour simulée par `?today=YYYY-MM-DD` (tests, démo), sinon date réelle. */
export function dateDuJour(today: string | undefined, maintenant: Date = new Date()): string {
  return dateSimulee(today) ?? isoAujourdhui(maintenant);
}

/**
 * Date du jour d'une session : `?today=` s'il est valide, sinon la date de référence de la démonstration (données datées :
 * retards, échéances et exemples chiffrés restent ceux de la SPEC quelle que soit la date réelle), sinon la date réelle.
 */
export function dateDeSession(today: string | undefined, dateDemo: string | null, maintenant: Date = new Date()): string {
  return dateSimulee(today) ?? dateDemo ?? isoAujourdhui(maintenant);
}

/**
 * Date d'une session selon le stockage ouvert : démonstration → date figée (`?today=` s'il est valide, sinon la date
 * de référence) ; dossier réel → date du poste, qui suit le changement de jour (`dateDuPoste`), `?today=` **ignoré** (une date
 * simulée sur des données réelles fausserait la clôture des semaines, les relances et la purge des données anciennes).
 */
export function datationDeSession(
  mode: 'dossier' | 'demo' | null,
  today: string | undefined,
  dateDemo: string | null,
  maintenant: Date = new Date(),
): { date: string; dateDuPoste: boolean } {
  if (mode === 'dossier') return { date: isoAujourdhui(maintenant), dateDuPoste: true };
  return { date: dateDeSession(today, mode === 'demo' ? dateDemo : null, maintenant), dateDuPoste: false };
}

const FORMAT_FIL = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Fil d'en-tête : « Projet de démonstration · lundi 19 octobre ». */
export function texteFil(projet: string, iso: string): string {
  return `${projet} · ${FORMAT_FIL.format(parseISO(iso))}`;
}
