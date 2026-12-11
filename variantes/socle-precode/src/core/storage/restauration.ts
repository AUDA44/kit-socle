/**
 * Comparaison et restauration à partir des instantanés (SECURITY_BACKUP §Restauration) :
 * projet entier, un fichier, ou un objet à une date (instantané antérieur le plus proche + rejeu du journal).
 * Un instantané `avant-restauration` est toujours pris juste avant d'écrire ; chaque restauration est journalisée.
 */
import { CLES_COLLECTIONS, collectionsEnregistrees, FICHIERS_COLLECTIONS } from '@core/domain/collections';
import type { LigneJournal, NomCollection } from '@core/domain/types';
import { joindreChemin } from './adapter';
import { AucunInstantaneError, ErreurStockage } from './errors';
import type { Changement } from './journal';
import { analyserFichier, changementsFichier, cleDuFichierProjet, type CleFichier, type Depot, type DonneesDe } from './repository';
import type { Instantanes } from './snapshots';

type Objet = Record<string, unknown>;

const estObjet = (v: unknown): v is Objet => typeof v === 'object' && v !== null && !Array.isArray(v);
const copie = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * Marge de rejeu avant la date d'un instantané : une écriture horodatée juste avant la prise de l'instantané a pu
 * arriver sur le disque après la lecture du fichier. Rejouer une ligne déjà incluse est sans effet (valeurs absolues).
 */
export const MARGE_REJEU_MS = 60_000;

// ───────────────────────── Rejeu du journal (pur) ─────────────────────────

/**
 * Applique une ligne de journal à l'état d'un objet (`null` = absent) : création (avant `null`) = objet entier,
 * suppression (après `null`) = absent, modification = champs de `apres` (un champ supprimé vaut `null`).
 */
export function appliquerLigne(etat: Objet | null, ligne: LigneJournal): Objet | null {
  if (ligne.action === 'unlock') return etat;
  const { avant, apres } = ligne;
  if (apres === null) return null;
  if (!estObjet(apres)) return etat;
  if (avant === null) return copie(apres);
  if (etat === null) return null;
  const suivant: Objet = { ...etat };
  for (const [champ, valeur] of Object.entries(apres)) suivant[champ] = valeur === undefined ? null : copie(valeur);
  return suivant;
}

/** Rejoue des lignes de journal, dans l'ordre chronologique, à partir d'un état. */
export function rejouer(etat: Objet | null, lignes: readonly LigneJournal[]): Objet | null {
  return [...lignes]
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
    .reduce<Objet | null>((e, l) => appliquerLigne(e, l), etat === null ? null : copie(etat));
}

// ───────────────────────── Comparaison ─────────────────────────

export interface ComparaisonFichier {
  fichier: string;
  cle: CleFichier;
  /** Identifiants des objets créés, modifiés, supprimés depuis l'instantané. */
  crees: string[];
  modifies: string[];
  supprimes: string[];
  changements: Changement[];
  /** Fichier absent/illisible dans l'instantané ou illisible sur le disque : pas de comparaison objet par objet. */
  illisible: 'instantane' | 'actuel' | null;
}

export interface Comparaison {
  instantane: string;
  date: string;
  fichiers: ComparaisonFichier[];
  totaux: { crees: number; modifies: number; supprimes: number };
  /** Fichiers de l'instantané qui ne correspondent à aucune collection active (non comparés). */
  nonGeres: string[];
}

/** Fichier d'une collection relatif au dossier du projet (`tickets.json`) ; lève pour une collection de la racine. */
export function fichierDansInstantane(cle: CleFichier): string {
  if (cle === 'projet') return 'projet.json';
  const f: { niveau: 'racine' | 'projet'; chemin: string } | undefined = FICHIERS_COLLECTIONS[cle];
  if (!f || f.niveau !== 'projet') {
    throw new ErreurStockage(`${f ? joindreChemin(f.chemin) : cle} n’est pas sauvegardé dans les instantanés du projet.`);
  }
  return joindreChemin(f.chemin);
}

/** Fichiers gérés du dossier du projet (`projet.json` + collections de niveau projet). */
function clesDuProjet(): CleFichier[] {
  return [
    'projet',
    ...collectionsEnregistrees()
      .filter((c) => c.niveau === 'projet')
      .map((c) => c.nom),
  ];
}

function vide(cle: CleFichier): object {
  return cle === 'projet' ? {} : { records: [] };
}

/** Changements objet par objet entre un instantané et l'état actuel du disque (créés / modifiés / supprimés depuis). */
export async function comparerInstantane(depot: Depot, instantanes: Instantanes, nom: string): Promise<Comparaison> {
  const ouvert = await instantanes.ouvrir(nom);
  const fichiers: ComparaisonFichier[] = [];
  const nonGeres = [...ouvert.textes.keys()].filter((f) => cleDuFichierProjet(f) === null);
  for (const cle of clesDuProjet()) {
    const fichier = fichierDansInstantane(cle);
    const texteInstantane = ouvert.textes.get(fichier);
    const actuel = await depot.adapter.readText(depot.chemin(cle));
    if (texteInstantane === undefined && !actuel) continue;
    const base: ComparaisonFichier = { fichier, cle, crees: [], modifies: [], supprimes: [], changements: [], illisible: null };
    if (texteInstantane === undefined) {
      fichiers.push({ ...base, illisible: 'instantane' });
      continue;
    }
    let avant: object;
    let apres: object;
    try {
      avant = analyserFichier(cle, texteInstantane, fichier);
    } catch {
      fichiers.push({ ...base, illisible: 'instantane' });
      continue;
    }
    try {
      apres = actuel ? analyserFichier(cle, actuel.text, fichier) : vide(cle);
    } catch {
      fichiers.push({ ...base, illisible: 'actuel' });
      continue;
    }
    const changements = changementsFichier(cle, avant, apres);
    fichiers.push({
      ...base,
      changements,
      crees: changements.filter((c) => c.action === 'create').map((c) => c.id),
      modifies: changements.filter((c) => c.action === 'update').map((c) => c.id),
      supprimes: changements.filter((c) => c.action === 'delete').map((c) => c.id),
    });
  }
  const somme = (champ: 'crees' | 'modifies' | 'supprimes') => fichiers.reduce((n, f) => n + f[champ].length, 0);
  return {
    instantane: nom,
    date: ouvert.manifeste.date,
    fichiers,
    totaux: { crees: somme('crees'), modifies: somme('modifies'), supprimes: somme('supprimes') },
    nonGeres,
  };
}

// ───────────────────────── Restauration ─────────────────────────

const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

function dateLisible(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : FORMAT_DATE.format(d);
}

export interface ResultatRestauration {
  /** Instantané `avant-restauration` pris juste avant. */
  avantRestauration: string;
  instantane: string;
  /** Fichiers remis dans l'état de l'instantané. */
  restaures: string[];
  /** Fichiers de l'instantané non restaurés (illisibles à l'époque ou sans collection active). */
  ignores: string[];
}

/**
 * Restaure des fichiers à l'état d'un instantané (tous les fichiers gérés qu'il contient si `cles` est omis).
 * L'instantané est vérifié (SHA-256) avant toute écriture ; un instantané `avant-restauration` est pris d'abord.
 */
export async function restaurerFichiers(
  depot: Depot,
  instantanes: Instantanes,
  nom: string,
  cles?: readonly CleFichier[],
): Promise<ResultatRestauration> {
  const ouvert = await instantanes.ouvrir(nom);
  const motif = `Restauration de l’instantané du ${dateLisible(ouvert.manifeste.date)} (${nom})`;
  const aRestaurer: { cle: CleFichier; donnees: DonneesDe<CleFichier>; fichier: string }[] = [];
  const ignores: string[] = [];
  if (cles) {
    for (const cle of cles) {
      const fichier = fichierDansInstantane(cle);
      const texte = ouvert.textes.get(fichier);
      if (texte === undefined) throw new ErreurStockage(`${fichier} ne figure pas dans l’instantané ${nom}.`);
      aRestaurer.push({ cle, fichier, donnees: analyserFichier(cle, texte, fichier) });
    }
  } else {
    for (const [fichier, texte] of ouvert.textes) {
      const cle = cleDuFichierProjet(fichier);
      if (cle === null) {
        ignores.push(fichier);
        continue;
      }
      try {
        aRestaurer.push({ cle, fichier, donnees: analyserFichier(cle, texte, fichier) });
      } catch {
        ignores.push(fichier);
      }
    }
  }
  const avant = await instantanes.creer('avant-restauration');
  // Pièces jointes (dossier captures/) : restaurées avec les fichiers du projet.
  if (aRestaurer.length > 0) {
    for (const [chemin, octets] of ouvert.fichiers) {
      if (chemin.startsWith('captures/')) await depot.conserverCapture(chemin, octets);
    }
  }
  for (const { cle, donnees } of aRestaurer) {
    await depot.restaurerDonnees(cle, donnees, { instantane: nom }, motif);
  }
  return { avantRestauration: avant.nom, instantane: nom, restaures: aRestaurer.map((r) => r.fichier), ignores };
}

/** Restaure tout le projet à l'état d'un instantané. */
export function restaurerProjet(depot: Depot, instantanes: Instantanes, nom: string): Promise<ResultatRestauration> {
  return restaurerFichiers(depot, instantanes, nom);
}

/** Restaure un seul fichier (collection ou `projet.json`) à l'état d'un instantané. */
export function restaurerFichier(depot: Depot, instantanes: Instantanes, nom: string, cle: CleFichier): Promise<ResultatRestauration> {
  return restaurerFichiers(depot, instantanes, nom, [cle]);
}

export interface ValeurALaDate {
  /** Objet tel qu'il était à la date (`null` : il n'existait pas). */
  valeur: Objet | null;
  /** Instantané de départ et sa date. */
  instantane: string;
  dateInstantane: string;
  /** Lignes du journal rejouées. */
  lignes: number;
}

/** Valeur d'un objet à une date (ISO) : instantané antérieur le plus proche + rejeu du journal jusqu'à la date. */
export async function valeurALaDate(
  depot: Depot,
  instantanes: Instantanes,
  cle: NomCollection,
  id: string,
  date: string,
): Promise<ValeurALaDate> {
  const fichier = fichierDansInstantane(cle);
  const trouve = await instantanes.anterieurA(date);
  if (!trouve) throw new AucunInstantaneError(date);
  const ouvert = await instantanes.ouvrir(trouve.nom);
  const texte = ouvert.textes.get(fichier);
  const champ = CLES_COLLECTIONS[cle];
  let base: Objet | null = null;
  if (texte !== undefined) {
    const records = analyserFichier(cle, texte, fichier).records as unknown as Objet[];
    base = records.find((r) => String(r[champ]) === id) ?? null;
  }
  const depuis = new Date(Date.parse(trouve.manifeste.date) - MARGE_REJEU_MS).toISOString();
  const { lignes } = await depot.journal(cle).lire({ collection: cle, id, depuis, jusqua: date });
  return { valeur: rejouer(base, lignes), instantane: trouve.nom, dateInstantane: trouve.manifeste.date, lignes: lignes.length };
}

export interface ResultatRestaurationObjet extends ValeurALaDate {
  avantRestauration: string;
}

/** Remet un objet dans l'état où il était à une date (le supprime s'il n'existait pas). */
export async function restaurerObjet(
  depot: Depot,
  instantanes: Instantanes,
  cle: NomCollection,
  id: string,
  date: string,
): Promise<ResultatRestaurationObjet> {
  const reconstitue = await valeurALaDate(depot, instantanes, cle, id, date);
  const avant = await instantanes.creer('avant-restauration');
  const champ = CLES_COLLECTIONS[cle];
  const valeur = reconstitue.valeur;
  // Pièces jointes de l'objet (captures/<id>/) restaurées avec lui.
  if (valeur !== null) {
    const ouvert = await instantanes.ouvrir(reconstitue.instantane);
    for (const [chemin, octets] of ouvert.fichiers) {
      if (chemin.startsWith(`captures/${id}/`)) await depot.conserverCapture(chemin, octets);
    }
  }
  await depot.mutate(
    cle,
    (d) => {
      const records = d.records as unknown as Objet[];
      const index = records.findIndex((r) => String(r[champ]) === id);
      let suivants: Objet[];
      if (valeur === null) suivants = records.filter((_, i) => i !== index);
      else if (index >= 0) suivants = records.map((r, i) => (i === index ? copie(valeur) : r));
      else suivants = [...records, copie(valeur)];
      return { ...d, records: suivants } as unknown as typeof d;
    },
    { action: 'restore', motif: `Restauration de ${id} à son état du ${dateLisible(date)}` },
  );
  return { ...reconstitue, avantRestauration: avant.nom };
}
