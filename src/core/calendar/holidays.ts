/**
 * Jours fériés français et jours ouvrés — calcul 100 % local, sans réseau.
 * Toutes les dates sont manipulées en ISO 'YYYY-MM-DD' et en UTC pour éviter
 * les décalages de fuseau horaire (cf. docs/BUSINESS_RULES.md §Calendrier).
 */

export interface OptionsCalendrier {
  /** Lundi de Pentecôte chômé (true par défaut). false = journée de solidarité travaillée. */
  pentecoteChomee?: boolean;
  /** Ajoute Vendredi saint et 26 décembre (Alsace-Moselle). false par défaut. */
  alsaceMoselle?: boolean;
}

export interface JourFerie {
  date: string; // YYYY-MM-DD
  nom: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoUTC = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const parseISO = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
};
export const addDays = (iso: string, n: number) => {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return isoUTC(d);
};

/** Dimanche de Pâques (algorithme grégorien de Meeus/Jones/Butcher). */
export function paques(annee: number): string {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return `${annee}-${pad(mois)}-${pad(jour)}`;
}

export function joursFeries(annee: number, options: OptionsCalendrier = {}): JourFerie[] {
  const { pentecoteChomee = true, alsaceMoselle = false } = options;
  const p = paques(annee);
  const liste: JourFerie[] = [
    { date: `${annee}-01-01`, nom: "Jour de l'an" },
    { date: addDays(p, 1), nom: 'Lundi de Pâques' },
    { date: `${annee}-05-01`, nom: 'Fête du Travail' },
    { date: `${annee}-05-08`, nom: 'Victoire 1945' },
    { date: addDays(p, 39), nom: 'Ascension' },
    { date: `${annee}-07-14`, nom: 'Fête nationale' },
    { date: `${annee}-08-15`, nom: 'Assomption' },
    { date: `${annee}-11-01`, nom: 'Toussaint' },
    { date: `${annee}-11-11`, nom: 'Armistice 1918' },
    { date: `${annee}-12-25`, nom: 'Noël' },
  ];
  if (pentecoteChomee) liste.push({ date: addDays(p, 50), nom: 'Lundi de Pentecôte' });
  if (alsaceMoselle) {
    liste.push({ date: addDays(p, -2), nom: 'Vendredi saint' });
    liste.push({ date: `${annee}-12-26`, nom: 'Saint-Étienne' });
  }
  return liste.sort((x, y) => x.date.localeCompare(y.date));
}

const cache = new Map<string, Set<string>>();
function ensembleFeries(annee: number, options: OptionsCalendrier): Set<string> {
  const cle = `${annee}|${options.pentecoteChomee ?? true}|${options.alsaceMoselle ?? false}`;
  let s = cache.get(cle);
  if (!s) {
    s = new Set(joursFeries(annee, options).map((j) => j.date));
    cache.set(cle, s);
  }
  return s;
}

export function estFerie(iso: string, options: OptionsCalendrier = {}): boolean {
  return ensembleFeries(Number(iso.slice(0, 4)), options).has(iso);
}

export function estWeekend(iso: string): boolean {
  const j = parseISO(iso).getUTCDay();
  return j === 0 || j === 6;
}

export function estOuvre(iso: string, options: OptionsCalendrier = {}): boolean {
  return !estWeekend(iso) && !estFerie(iso, options);
}

/** Nombre de jours ouvrés entre deux dates incluses (0 si fin < début). */
export function joursOuvres(debut: string, fin: string, options: OptionsCalendrier = {}): number {
  if (fin < debut) return 0;
  let n = 0;
  for (let d = debut; d <= fin; d = addDays(d, 1)) if (estOuvre(d, options)) n++;
  return n;
}
