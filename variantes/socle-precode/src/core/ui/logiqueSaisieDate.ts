/**
 * Saisie d'une date au format français `jj/mm/aaaa`, quelle que soit la langue du navigateur (le champ natif `type="date"`
 * suit la langue du navigateur, pas celle de la page). Fonctions pures : masque de saisie, analyse, messages.
 * Les données restent en ISO `AAAA-MM-JJ` ; toute date réelle de l'an 1000 à 9999 (une date de naissance d'avant 2000
 * reste valide) ; une plage plus étroite se donne avec `min` / `max` du champ.
 */

/** Date calendaire réelle `AAAA-MM-JJ` (pas de 31/02), années 1000 à 9999. */
export function estDateReelle(valeur: string | null | undefined): valeur is string {
  if (typeof valeur !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur);
  if (!m) return false;
  const a = Number(m[1]);
  const mo = Number(m[2]);
  const j = Number(m[3]);
  if (a < 1000 || mo < 1 || mo > 12 || j < 1) return false;
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j;
}

const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_FR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

/** `2026-11-21` → `21/11/2026` ; `''` ou texte non ISO → `''`. */
export function isoVersTexte(iso: string): string {
  const m = RE_ISO.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/**
 * Masque appliqué à chaque frappe : chiffres et barres seulement (`.`, `-` et espace deviennent `/`), barre ajoutée après le
 * jour et le mois à deux chiffres, année limitée à quatre chiffres. Une date ISO collée (`2026-11-21`) est convertie.
 */
export function masquerSaisie(brut: string): string {
  const texte = brut.trim();
  if (RE_ISO.test(texte)) return isoVersTexte(texte);
  let sortie = '';
  let groupe = 0;
  let chiffres = 0;
  for (const c of texte.replace(/[.\-\s]/g, '/')) {
    if (c === '/') {
      if (chiffres > 0 && groupe < 2) {
        sortie += '/';
        groupe += 1;
        chiffres = 0;
      }
    } else if (c >= '0' && c <= '9') {
      if (groupe < 2 && chiffres === 2) {
        sortie += '/';
        groupe += 1;
        chiffres = 0;
      }
      if (groupe === 2 && chiffres === 4) continue;
      sortie += c;
      chiffres += 1;
    }
  }
  return sortie;
}

export type AnalyseDate =
  | { etat: 'vide' }
  | { etat: 'valide'; iso: string }
  /** Jour, mois et année saisis, mais la date n'existe pas (31/02) ou sort de 2000-2099. */
  | { etat: 'inexistante' }
  /** Saisie en cours ou illisible. */
  | { etat: 'incomplete' };

/** Analyse le texte saisi : `21/11/2026`, `1/5/2026`, `21112026` ou une date ISO. */
export function analyserSaisie(texte: string): AnalyseDate {
  const t = texte.trim();
  if (t === '') return { etat: 'vide' };
  let iso: string | null = null;
  const iso8601 = RE_ISO.exec(t);
  const fr = RE_FR.exec(t) ?? (/^\d{8}$/.test(t) ? [t, t.slice(0, 2), t.slice(2, 4), t.slice(4)] : null);
  if (iso8601) iso = t;
  else if (fr) iso = `${fr[3]}-${String(fr[2]).padStart(2, '0')}-${String(fr[1]).padStart(2, '0')}`;
  if (iso === null) return { etat: 'incomplete' };
  return estDateReelle(iso) ? { etat: 'valide', iso } : { etat: 'inexistante' };
}

/** ISO de la saisie, `''` si elle est vide, incomplète ou inexistante (jamais une date différente de celle affichée). */
export function isoDeSaisie(texte: string): string {
  const a = analyserSaisie(texte);
  return a.etat === 'valide' ? a.iso : '';
}

/**
 * Message d'erreur de la saisie : une date inexistante est signalée dès qu'elle est complète ; une saisie incomplète
 * seulement quand le champ est quitté (`quitte`), pour ne pas interrompre la frappe.
 */
export function messageSaisie(texte: string, quitte: boolean): string | undefined {
  const a = analyserSaisie(texte);
  if (a.etat === 'inexistante') {
    const m = RE_FR.exec(texte.trim());
    const annee = m ? Number(m[3]) : 0;
    if (m && annee < 1000) return 'Saisissez une année à quatre chiffres (ex. 21/11/2026).';
    return `La date « ${texte.trim()} » n’existe pas.`;
  }
  if (a.etat === 'incomplete' && quitte) return 'Saisissez la date au format jj/mm/aaaa (ex. 21/11/2026).';
  return undefined;
}

/** Message d'erreur de plage (comparaison lexicographique, valide pour l'ISO). */
export function messagePlage(valeur: string, min?: string, max?: string): string | undefined {
  if (!valeur) return undefined;
  if (min && valeur < min) return `La date doit être le ${isoVersTexte(min)} ou après.`;
  if (max && valeur > max) return `La date doit être le ${isoVersTexte(max)} ou avant.`;
  return undefined;
}
