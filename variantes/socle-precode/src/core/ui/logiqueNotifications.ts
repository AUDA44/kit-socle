/** Logique pure du centre de notifications : regroupement, compteur et formats d'affichage. */
import { dateDe } from '@core/calendar/dates';

export interface NotificationCentre {
  id: string;
  titre: string;
  texte?: string;
  /** Date ou horodatage ISO. */
  date: string;
  lue: boolean;
  lien?: string;
}

export interface NotificationsRegroupees {
  aTraiter: NotificationCentre[];
  dejaLues: NotificationCentre[];
}

/** Plus récentes d'abord ; à date égale, l'ordre d'origine est conservé. */
function parDateDecroissante(liste: readonly NotificationCentre[]): NotificationCentre[] {
  return liste
    .map((n, i) => ({ n, i }))
    .sort((a, b) => (a.n.date === b.n.date ? a.i - b.i : a.n.date < b.n.date ? 1 : -1))
    .map(({ n }) => n);
}

/** Sépare les notifications non lues (« À traiter ») des autres (« Déjà lues »), chaque groupe trié du plus récent au plus ancien. */
export function regrouperNotifications(notifications: readonly NotificationCentre[]): NotificationsRegroupees {
  return {
    aTraiter: parDateDecroissante(notifications.filter((n) => !n.lue)),
    dejaLues: parDateDecroissante(notifications.filter((n) => n.lue)),
  };
}

export function compterNonLues(notifications: readonly NotificationCentre[]): number {
  return notifications.reduce((n, x) => (x.lue ? n : n + 1), 0);
}

/** Texte de la pastille : le nombre, plafonné à « 99+ ». */
export function libellePastille(nonLues: number): string {
  return nonLues > 99 ? '99+' : String(nonLues);
}

/** Nom accessible du bouton cloche. */
export function libelleCloche(nonLues: number): string {
  if (nonLues <= 0) return 'Notifications, aucune non lue';
  return `${nonLues} ${nonLues > 1 ? 'notifications non lues' : 'notification non lue'}`;
}

const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'] as const;

/** Date courte « 21 nov. 2026 » ; le texte d'origine est renvoyé s'il n'est pas une date ISO. */
export function formaterDateNotification(valeur: string): string {
  const d = dateDe(valeur);
  if (!d) return valeur;
  return `${Number(d.slice(8, 10))} ${MOIS_COURTS[Number(d.slice(5, 7)) - 1] ?? ''} ${d.slice(0, 4)}`;
}
