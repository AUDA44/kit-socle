/**
 * Empreinte carbone estimée d'un écran ouvert (modèle Sustainable Web Design v4, ordre de grandeur) et
 * note de poids de page (échelle Digital Carbon Rating). Fonctions pures, sans bibliothèque ni licence.
 */

const OCTETS_PAR_GO = 1e9;
/** Énergie d'usage (réseau, serveurs, terminal) par Go transféré. */
const KWH_USAGE_PAR_GO = 0.194;
/** Énergie incorporée (fabrication des équipements) par Go transféré. */
const KWH_FABRICATION_PAR_GO = 0.106;
/** Électricité en France (ADEME). */
const G_PAR_KWH_FRANCE = 52;
/** Moyenne mondiale, pour la fabrication des équipements. */
const G_PAR_KWH_MONDE = 494;

export interface Volumes {
  utilisateurs: number;
  ouverturesParJour: number;
  joursParAn: number;
}

export const VOLUMES_DEFAUT: Volumes = { utilisateurs: 5, ouverturesParJour: 10, joursParAn: 220 };

export interface Empreinte {
  /** g CO₂e par ouverture de l'application. */
  gParOuverture: number;
  kgParAn: number;
  kwhParAn: number;
  /** Part de la fabrication des équipements dans l'empreinte (0 à 1). */
  partFabrication: number;
}

const G_USAGE_PAR_GO = KWH_USAGE_PAR_GO * G_PAR_KWH_FRANCE;
const G_FABRICATION_PAR_GO = KWH_FABRICATION_PAR_GO * G_PAR_KWH_MONDE;

export function empreinte(octets: number, volumes: Volumes): Empreinte {
  const go = Math.max(0, octets) / OCTETS_PAR_GO;
  const ouvertures = volumes.utilisateurs * volumes.ouverturesParJour * volumes.joursParAn;
  const gParOuverture = go * (G_USAGE_PAR_GO + G_FABRICATION_PAR_GO);
  return {
    gParOuverture,
    kgParAn: (gParOuverture * ouvertures) / 1000,
    kwhParAn: go * (KWH_USAGE_PAR_GO + KWH_FABRICATION_PAR_GO) * ouvertures,
    partFabrication: G_FABRICATION_PAR_GO / (G_USAGE_PAR_GO + G_FABRICATION_PAR_GO),
  };
}

export type NoteCarbone = 'A+' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const NOTES_CARBONE: readonly NoteCarbone[] = ['A+', 'A', 'B', 'C', 'D', 'E', 'F'];

/** Limites hautes en Ko (poids de page) de chaque note, sauf F. */
const LIMITES_KO: readonly (readonly [NoteCarbone, number])[] = [
  ['A+', 272.51],
  ['A', 531.15],
  ['B', 975.85],
  ['C', 1410.39],
  ['D', 1875.01],
  ['E', 2419.56],
];

export function noteCarbone(octets: number): NoteCarbone {
  const ko = octets / 1000;
  return LIMITES_KO.find(([, limite]) => ko <= limite)?.[0] ?? 'F';
}

/** Nombre à la française : virgule décimale, espace fine insécable entre les milliers. */
export function formaterNombre(valeur: number, decimales = 0): string {
  const [entier = '0', fraction] = valeur.toFixed(decimales).split('.');
  const groupes = entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return fraction === undefined ? groupes : `${groupes},${fraction}`;
}

/** Taille lisible : en Mo à partir de 1 Mo, sinon en Ko (« 3,77 Mo », « 0 Ko »). */
export function formaterTaille(octets: number): string {
  if (octets >= 1024 * 1024) return `${formaterNombre(octets / (1024 * 1024), 2)} Mo`;
  return `${formaterNombre(octets / 1024, octets < 10 * 1024 ? 1 : 0).replace(',0', '')} Ko`;
}

/** Entier de volume saisi : au moins 1 (une saisie vide ou illisible vaut 1). */
export function volumeSaisi(texte: string): number {
  const n = Number.parseInt(texte, 10);
  return Number.isNaN(n) || n < 1 ? 1 : n;
}
