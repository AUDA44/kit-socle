/** Regroupement par jour des événements d'une fiche (logique pure, sans React). */

export interface EvenementBrut {
  /** Date ISO : « 2026-03-03 » (jour seul) ou « 2026-03-03T14:32:00Z » (avec heure). */
  date: string;
}

export interface GroupeJour<E extends EvenementBrut> {
  /** Clé « AAAA-MM-JJ » (jour local), ou « inconnue » pour les dates illisibles. */
  jour: string;
  /** « mardi 3 mars 2026 » (ou « Date inconnue »). */
  libelle: string;
  evenements: E[];
}

const FORMAT_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const FORMAT_HEURE = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const JOUR_SEUL = /^(\d{4})-(\d{2})-(\d{2})$/;

export const JOUR_INCONNU = 'inconnue';

/** Lit une date ISO ; un jour seul est lu en heure locale (et non en UTC) pour ne pas glisser d'un jour. */
export function analyserDate(iso: string): Date | null {
  const m = JOUR_SEUL.exec(iso);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function aUneHeure(iso: string): boolean {
  return !JOUR_SEUL.test(iso);
}

export function cleJour(d: Date): string {
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

export function libelleJour(d: Date): string {
  return FORMAT_JOUR.format(d);
}

export function libelleHeure(d: Date): string {
  return FORMAT_HEURE.format(d);
}

/**
 * Regroupe par jour. Jours et événements d'un même jour sont triés du plus récent au plus ancien (défaut) ou l'inverse ;
 * les dates illisibles sont rassemblées en dernier.
 */
export function grouperParJour<E extends EvenementBrut>(
  evenements: readonly E[],
  ordre: 'recent-en-premier' | 'ancien-en-premier' = 'recent-en-premier',
): Array<GroupeJour<E>> {
  const facteur = ordre === 'recent-en-premier' ? -1 : 1;
  const lus = evenements.map((e, index) => ({ e, index, d: analyserDate(e.date) }));
  const valides = lus.filter((x): x is typeof x & { d: Date } => x.d !== null);
  valides.sort((a, b) => (a.d.getTime() - b.d.getTime()) * facteur || (a.index - b.index) * facteur);

  const groupes: Array<GroupeJour<E>> = [];
  for (const { e, d } of valides) {
    const jour = cleJour(d);
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.jour === jour) dernier.evenements.push(e);
    else groupes.push({ jour, libelle: libelleJour(d), evenements: [e] });
  }
  const inconnus = lus.filter((x) => x.d === null).map((x) => x.e);
  if (inconnus.length > 0) groupes.push({ jour: JOUR_INCONNU, libelle: 'Date inconnue', evenements: inconnus });
  return groupes;
}
