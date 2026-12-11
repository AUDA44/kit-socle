/**
 * Limitation des essais de connexion (SECURITY_BACKUP §Comptes) : 5 échecs consécutifs imposent une attente
 * de 30 s, côté interface. État pur, sans horloge : l'instant courant est toujours passé en paramètre.
 */

export const ECHECS_MAX = 5;
export const ATTENTE_MS = 30_000;

export interface EtatTentatives {
  /** Échecs consécutifs depuis la dernière réussite ou la fin de la dernière attente. */
  echecs: number;
  /** Instant (ms) jusqu'auquel les essais sont refusés ; `null` sans attente. */
  bloqueJusqua: number | null;
}

export const TENTATIVES_INITIALES: EtatTentatives = { echecs: 0, bloqueJusqua: null };

/** Millisecondes d'attente restantes (0 : un essai est permis). */
export function attenteRestante(etat: EtatTentatives, maintenant: number): number {
  return etat.bloqueJusqua === null ? 0 : Math.max(0, etat.bloqueJusqua - maintenant);
}

/** Un échec : au 5e consécutif, l'attente commence et le compteur repart à zéro pour la suite. */
export function enregistrerEchec(etat: EtatTentatives, maintenant: number): EtatTentatives {
  const base = attenteRestante(etat, maintenant) === 0 && etat.bloqueJusqua !== null ? TENTATIVES_INITIALES : etat;
  const echecs = base.echecs + 1;
  return echecs >= ECHECS_MAX ? { echecs: 0, bloqueJusqua: maintenant + ATTENTE_MS } : { echecs, bloqueJusqua: null };
}

/** Une réussite remet le compteur à zéro. */
export function enregistrerReussite(): EtatTentatives {
  return TENTATIVES_INITIALES;
}

/** « Trop d’essais : réessayez dans 30 s. » */
export function messageAttente(restantMs: number): string {
  return `Trop d’essais infructueux : réessayez dans ${Math.ceil(restantMs / 1000)} s.`;
}
