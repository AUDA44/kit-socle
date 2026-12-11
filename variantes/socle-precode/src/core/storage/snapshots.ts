/**
 * Instantanés complets (niveau 2, D17) : `_backups/instantanes/<AAAA-MM-JJ_HHmm>_<motif>.zip` (fflate, tous les
 * JSON du projet) + `<même nom>.manifest.json` (date, motif, utilisateur, sha256 et nombre d'objets par fichier).
 *
 * - Quotidien : le premier poste qui ouvre l'application dans la journée crée `.jour-AAAA-MM-JJ` avec
 *   `createIfAbsent` ; les autres postes ne font rien.
 * - Rétention : 14 quotidiens, 8 hebdomadaires (le plus ancien de chaque semaine ISO), 12 mensuels.
 * - Copie secondaire facultative (`options.copieSecondaire` du projet, désactivée par défaut).
 * - Intégrité : chaque fichier du zip est comparé à son empreinte SHA-256 (WebCrypto).
 */
import { unzipSync, zipSync, type Zippable } from 'fflate';
import { cleSemaineIso } from '@core/calendar/semaines';
import { FICHIERS_PROJET } from '@core/domain/collections';
import { manifesteInstantaneSchema, valider } from '@core/domain/schemas';
import type { FichierManifeste, ManifesteInstantane, MotifInstantane } from '@core/domain/types';
import { depuisOctets, joindreChemin, serialiserJson, type StorageAdapter } from './adapter';
import { InstantaneCorrompuError } from './errors';
import type { Depot } from './repository';

export const MOTIFS_INSTANTANE: readonly MotifInstantane[] = [
  'quotidien',
  'avant-import',
  'avant-cloture',
  'avant-restauration',
  'avant-purge',
  'manuel',
];

export const LIBELLES_MOTIF: Record<MotifInstantane, string> = {
  quotidien: 'Quotidien',
  'avant-import': 'Avant import',
  'avant-cloture': 'Avant clôture',
  'avant-restauration': 'Avant restauration',
  'avant-purge': 'Avant purge',
  manuel: 'Manuel',
};

/** Nombre d'instantanés quotidiens conservés à chaque niveau de rétention. */
export const RETENTION = { quotidiens: 14, hebdomadaires: 8, mensuels: 12 } as const;

export const EXT_ZIP = '.zip';
export const EXT_MANIFESTE = '.manifest.json';

export function dossierInstantanes(dossierProjet: string): string {
  return joindreChemin(dossierProjet, '_backups', 'instantanes');
}

// ───────────────────────── Noms ─────────────────────────

const p2 = (n: number) => String(n).padStart(2, '0');

/** Nom (sans extension) d'un instantané, horodaté en UTC : `2026-10-20_0800_quotidien`, `…_manuel_2`. */
export function nomInstantane(ms: number, motif: MotifInstantane, rang = 0): string {
  const d = new Date(ms);
  const base = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}_${p2(d.getUTCHours())}${p2(
    d.getUTCMinutes(),
  )}_${motif}`;
  return rang === 0 ? base : `${base}_${rang + 1}`;
}

/** Instantané décrit par son nom de fichier. */
export interface NomInstantane {
  /** Nom sans extension. */
  nom: string;
  /** Horodatage ISO (UTC, à la minute) tiré du nom. */
  date: string;
  /** Jour `YYYY-MM-DD` (UTC). */
  jour: string;
  motif: MotifInstantane;
  /** Rang dans la même minute (0 pour le premier). */
  rang: number;
}

const RE_NOM = new RegExp(
  `^((\\d{4}-\\d{2}-\\d{2})_(\\d{2})(\\d{2})_(${MOTIFS_INSTANTANE.join('|')})(?:_(\\d+))?)(?:\\.zip|\\.manifest\\.json)?$`,
);

/** Lit un nom d'instantané (avec ou sans extension `.zip` / `.manifest.json`) ; `null` si ce n'en est pas un. */
export function lireNomInstantane(nomFichier: string): NomInstantane | null {
  const m = RE_NOM.exec(nomFichier);
  if (!m) return null;
  const [, nom, jour, h, mi, motif, rang] = m;
  const date = `${jour}T${h}:${mi}:00.000Z`;
  if (!nom || !jour || Number.isNaN(Date.parse(date)) || new Date(date).toISOString() !== date) return null;
  return { nom, date, jour, motif: motif as MotifInstantane, rang: rang === undefined ? 0 : Number(rang) - 1 };
}

/** Du plus récent au plus ancien. */
export function comparerInstantanes(a: NomInstantane, b: NomInstantane): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return b.rang - a.rang || (a.nom < b.nom ? 1 : a.nom > b.nom ? -1 : 0);
}

// ───────────────────────── Rétention (pure) ─────────────────────────

export type NiveauRetention = 'quotidien' | 'hebdomadaire' | 'mensuel' | 'ponctuel';

export interface DecisionRetention {
  conserves: { nom: string; niveau: NiveauRetention }[];
  supprimes: string[];
}

const plusAncien = (liste: readonly NomInstantane[]): NomInstantane =>
  [...liste].sort(comparerInstantanes)[liste.length - 1] as NomInstantane;

/** Regroupe par clé, en gardant l'ordre du plus récent au plus ancien des groupes. */
function grouper(liste: readonly NomInstantane[], cle: (i: NomInstantane) => string): NomInstantane[][] {
  const groupes = new Map<string, NomInstantane[]>();
  for (const i of liste) groupes.set(cle(i), [...(groupes.get(cle(i)) ?? []), i]);
  return [...groupes.entries()].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0)).map(([, g]) => g);
}

/**
 * Rétention 14 / 8 / 12 (D17), niveaux disjoints, appliquée aux instantanés quotidiens :
 * 1. un seul quotidien par jour (le plus ancien) ;
 * 2. quotidiens : les 14 jours les plus récents ;
 * 3. hebdomadaires : parmi les autres, le plus ancien de chaque semaine ISO, pour les 8 semaines les plus récentes ;
 * 4. mensuels : parmi les autres, le plus ancien de chaque mois, pour les 12 mois les plus récents.
 * Les instantanés ponctuels (avant import, clôture, restauration, manuel) sont conservés tant qu'ils ne sont pas
 * plus anciens que le plus ancien quotidien conservé.
 */
export function decisionRetention(instantanes: readonly NomInstantane[], retention = RETENTION): DecisionRetention {
  const tries = [...instantanes].sort(comparerInstantanes);
  const quotidiens = tries.filter((i) => i.motif === 'quotidien');
  const conserves: DecisionRetention['conserves'] = [];
  const garder = new Set<string>();
  const ajouter = (liste: readonly NomInstantane[], niveau: NiveauRetention) => {
    for (const i of liste) {
      garder.add(i.nom);
      conserves.push({ nom: i.nom, niveau });
    }
  };

  const parJour = grouper(quotidiens, (i) => i.jour).map(plusAncien);
  ajouter(parJour.slice(0, retention.quotidiens), 'quotidien');
  let restants = parJour.slice(retention.quotidiens);

  const hebdo = grouper(restants, (i) => cleSemaineIso(i.jour))
    .map(plusAncien)
    .slice(0, retention.hebdomadaires);
  ajouter(hebdo, 'hebdomadaire');
  restants = restants.filter((i) => !garder.has(i.nom));

  const mensuels = grouper(restants, (i) => i.jour.slice(0, 7))
    .map(plusAncien)
    .slice(0, retention.mensuels);
  ajouter(mensuels, 'mensuel');

  const quotidiensGardes = quotidiens.filter((i) => garder.has(i.nom));
  const limite = quotidiensGardes.length > 0 ? (quotidiensGardes[quotidiensGardes.length - 1]?.date ?? null) : null;
  ajouter(
    tries.filter((i) => i.motif !== 'quotidien' && (limite === null || i.date >= limite)),
    'ponctuel',
  );

  return { conserves, supprimes: tries.filter((i) => !garder.has(i.nom)).map((i) => i.nom) };
}

// ───────────────────────── Empreintes, contenu ─────────────────────────

/** Empreinte SHA-256 hexadécimale (WebCrypto). */
export async function sha256Hex(octets: Uint8Array): Promise<string> {
  const empreinte = await crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(empreinte)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

/** Nombre d'objets d'un fichier JSON : longueur de `records`, 1 pour un document unique, 0 s'il est illisible. */
export function compterObjets(texte: string): number {
  try {
    const valeur = JSON.parse(texte) as unknown;
    if (typeof valeur !== 'object' || valeur === null) return 0;
    const records = (valeur as { records?: unknown }).records;
    return Array.isArray(records) ? records.length : 1;
  } catch {
    return 0;
  }
}

/** Fichiers du projet à sauvegarder : ceux du catalogue + tout autre `.json` du dossier du projet. */
async function fichiersASauvegarder(adapter: StorageAdapter, dossierProjet: string): Promise<string[]> {
  const presents = (await adapter.list(dossierProjet))
    .filter((e) => e.kind === 'file' && e.name.toLowerCase().endsWith('.json') && !e.name.startsWith('.'))
    .map((e) => e.name);
  const ordre = [...FICHIERS_PROJET];
  const autres = presents.filter((n) => !ordre.includes(n)).sort();
  const captures: string[] = [];
  for (const dossier of await adapter.list(joindreChemin(dossierProjet, 'captures'))) {
    if (dossier.kind !== 'dir' || !/^(?:ANO|DEM)-\d+$/.test(dossier.name)) continue;
    for (const fichier of await adapter.list(joindreChemin(dossierProjet, 'captures', dossier.name))) {
      if (fichier.kind === 'file' && /^photo_[a-z0-9]{8}\.(?:png|jpg|webp)$/.test(fichier.name)) {
        captures.push(`captures/${dossier.name}/${fichier.name}`);
      }
    }
  }
  return [...ordre.filter((n) => presents.includes(n)), ...autres, ...captures.sort()];
}

export interface ContenuInstantane {
  manifeste: ManifesteInstantane;
  /** Nom de fichier → octets. */
  fichiers: Map<string, Uint8Array>;
}

/** Lit les fichiers du projet et prépare le zip et le manifeste. */
export async function preparerInstantane(
  adapter: StorageAdapter,
  dossierProjet: string,
  motif: MotifInstantane,
  user: string,
  ms: number,
): Promise<ContenuInstantane> {
  const fichiers = new Map<string, Uint8Array>();
  const entrees: FichierManifeste[] = [];
  for (const nom of await fichiersASauvegarder(adapter, dossierProjet)) {
    const octets = await adapter.readBinary(joindreChemin(dossierProjet, nom));
    if (!octets) continue;
    fichiers.set(nom, octets);
    entrees.push({
      nom,
      octets: octets.length,
      sha256: await sha256Hex(octets),
      records: nom.endsWith('.json') ? compterObjets(depuisOctets(octets)) : 0,
    });
  }
  return { manifeste: { date: new Date(ms).toISOString(), motif, user, fichiers: entrees }, fichiers };
}

/** Zip (fflate, synchrone) des fichiers. */
export function zipper(fichiers: ReadonlyMap<string, Uint8Array>, ms: number): Uint8Array {
  const contenu: Zippable = {};
  // Les zips ne savent pas dater avant 1980 (horloges simulées des tests).
  const mtime = Math.max(ms, Date.UTC(1980, 0, 2));
  // Copie dans un Uint8Array du domaine courant : fflate reconnaît les fichiers par `instanceof Uint8Array`.
  for (const [nom, octets] of fichiers) contenu[nom] = [new Uint8Array(octets), { mtime }];
  return zipSync(contenu, { level: 6 });
}

export interface InstantaneCree {
  nom: string;
  zip: string;
  manifeste: ManifesteInstantane;
  /** Copie secondaire : `null` si désactivée, sinon dossier écrit ou message d'erreur. */
  secondaire: { dossier: string; erreur: string | null } | null;
}

/**
 * Écrit l'instantané dans `dossier` : réserve le nom avec `createIfAbsent` sur le manifeste (suffixe `_2`, `_3`…
 * dans la même minute), puis écrit le zip.
 */
export async function ecrireInstantane(
  adapter: StorageAdapter,
  dossier: string,
  contenu: { manifeste: ManifesteInstantane; zip: Uint8Array },
): Promise<string> {
  const ms = Date.parse(contenu.manifeste.date);
  const texte = serialiserJson(contenu.manifeste);
  for (let rang = 0; ; rang++) {
    const nom = nomInstantane(ms, contenu.manifeste.motif, rang);
    if (await adapter.exists(joindreChemin(dossier, nom + EXT_ZIP))) continue;
    if (!(await adapter.createIfAbsent(joindreChemin(dossier, nom + EXT_MANIFESTE), texte))) continue;
    await adapter.writeBinary(joindreChemin(dossier, nom + EXT_ZIP), contenu.zip);
    return nom;
  }
}

// ───────────────────────── Liste, rétention, vérification ─────────────────────────

export interface InstantaneListe extends NomInstantane {
  zip: string;
  manifeste: string;
  /** Faux si le zip ou le manifeste manque. */
  complet: boolean;
}

/** Instantanés d'un dossier, du plus récent au plus ancien. */
export async function listerInstantanes(adapter: StorageAdapter, dossier: string): Promise<InstantaneListe[]> {
  const parNom = new Map<string, { info: NomInstantane; zip: boolean; manifeste: boolean }>();
  for (const e of await adapter.list(dossier)) {
    if (e.kind !== 'file') continue;
    const zip = e.name.endsWith(EXT_ZIP);
    const manifeste = e.name.endsWith(EXT_MANIFESTE);
    if (!zip && !manifeste) continue;
    const info = lireNomInstantane(e.name);
    if (!info) continue;
    const courant = parNom.get(info.nom) ?? { info, zip: false, manifeste: false };
    parNom.set(info.nom, { info, zip: courant.zip || zip, manifeste: courant.manifeste || manifeste });
  }
  return [...parNom.values()]
    .map(({ info, zip, manifeste }) => ({
      ...info,
      zip: joindreChemin(dossier, info.nom + EXT_ZIP),
      manifeste: joindreChemin(dossier, info.nom + EXT_MANIFESTE),
      complet: zip && manifeste,
    }))
    .sort(comparerInstantanes);
}

/** Supprime les instantanés hors rétention (zip et manifeste) ; renvoie leurs noms. */
export async function appliquerRetention(adapter: StorageAdapter, dossier: string, retention = RETENTION): Promise<string[]> {
  const liste = await listerInstantanes(adapter, dossier);
  const { supprimes } = decisionRetention(liste, retention);
  for (const nom of supprimes) {
    await adapter.remove(joindreChemin(dossier, nom + EXT_ZIP));
    await adapter.remove(joindreChemin(dossier, nom + EXT_MANIFESTE));
  }
  return supprimes;
}

export interface VerificationInstantane {
  nom: string;
  valide: boolean;
  /** Problèmes lisibles (vide si l'instantané est intact). */
  problemes: string[];
  manifeste: ManifesteInstantane | null;
}

/** Lit le manifeste d'un instantané ; `null` s'il est absent ou invalide. */
export async function lireManifeste(adapter: StorageAdapter, dossier: string, nom: string): Promise<ManifesteInstantane | null> {
  const lu = await adapter.readText(joindreChemin(dossier, nom + EXT_MANIFESTE));
  if (!lu) return null;
  try {
    const r = valider(manifesteInstantaneSchema, JSON.parse(lu.text) as unknown);
    return r.ok ? r.donnees : null;
  } catch {
    return null;
  }
}

/** Vérifie un instantané : manifeste conforme, zip lisible, chaque fichier présent avec la bonne taille et le bon SHA-256. */
export async function verifierInstantane(
  adapter: StorageAdapter,
  dossier: string,
  nom: string,
): Promise<VerificationInstantane & { fichiers: Map<string, Uint8Array> }> {
  const problemes: string[] = [];
  const fichiers = new Map<string, Uint8Array>();
  const texteManifeste = await adapter.readText(joindreChemin(dossier, nom + EXT_MANIFESTE));
  let manifeste: ManifesteInstantane | null = null;
  if (!texteManifeste) problemes.push('manifeste absent');
  else {
    try {
      const r = valider(manifesteInstantaneSchema, JSON.parse(texteManifeste.text) as unknown, nom + EXT_MANIFESTE);
      if (r.ok) manifeste = r.donnees;
      else problemes.push(`manifeste non conforme (${r.erreurs[0] ?? 'contenu invalide'})`);
    } catch {
      problemes.push('manifeste illisible');
    }
  }
  const zip = await adapter.readBinary(joindreChemin(dossier, nom + EXT_ZIP));
  let contenu: Record<string, Uint8Array> | null = null;
  if (!zip) problemes.push('archive zip absente');
  else {
    try {
      contenu = unzipSync(zip);
    } catch {
      problemes.push('archive zip illisible');
    }
  }
  if (manifeste && contenu) {
    const attendus = new Set(manifeste.fichiers.map((f) => f.nom));
    for (const f of manifeste.fichiers) {
      const octets = contenu[f.nom];
      if (!octets) {
        problemes.push(`${f.nom} manque dans l’archive`);
        continue;
      }
      if (octets.length !== f.octets) problemes.push(`${f.nom} : taille différente du manifeste`);
      else if ((await sha256Hex(octets)) !== f.sha256) problemes.push(`${f.nom} : empreinte SHA-256 différente`);
      else fichiers.set(f.nom, octets);
    }
    for (const n of Object.keys(contenu)) if (!attendus.has(n)) problemes.push(`${n} n’est pas listé dans le manifeste`);
  }
  return { nom, valide: problemes.length === 0, problemes, manifeste, fichiers };
}

// ───────────────────────── Gestionnaire lié au dépôt ─────────────────────────

/** Second dossier de copie des instantanés (D17). */
export interface DestinationSecondaire {
  adapter: StorageAdapter;
  dossier: string;
}

export interface OptionsInstantanes {
  /**
   * Destination secondaire : `undefined` = lue dans `options.copieSecondaire` du projet (`projets.json`),
   * `null` = désactivée.
   */
  secondaire?: DestinationSecondaire | null;
}

/** Contenu vérifié d'un instantané, prêt à être comparé ou restauré. */
export interface InstantaneOuvert {
  nom: string;
  manifeste: ManifesteInstantane;
  /** Nom de fichier → texte. */
  textes: Map<string, string>;
  fichiers: Map<string, Uint8Array>;
}

/** Instantanés du projet d'un dépôt. */
export class Instantanes {
  readonly dossier: string;

  constructor(
    readonly depot: Depot,
    private readonly options: OptionsInstantanes = {},
  ) {
    this.dossier = dossierInstantanes(depot.dossierProjet);
  }

  /** Destination secondaire effective, ou `null` si l'option est désactivée. */
  secondaire(): DestinationSecondaire | null {
    if (this.options.secondaire !== undefined) return this.options.secondaire;
    const dossierProjet = joindreChemin(this.depot.dossierProjet);
    const projet = this.depot.enCache('projets')?.records.find((p) => joindreChemin(p.dossier) === dossierProjet);
    const chemin = projet?.options.copieSecondaire?.trim();
    if (!projet || !chemin) return null;
    return { adapter: this.depot.adapter, dossier: joindreChemin(chemin, projet.code) };
  }

  lister(): Promise<InstantaneListe[]> {
    return listerInstantanes(this.depot.adapter, this.dossier);
  }

  manifeste(nom: string): Promise<ManifesteInstantane | null> {
    return lireManifeste(this.depot.adapter, this.dossier, nom);
  }

  /** Crée un instantané complet, applique la rétention, puis copie vers le dossier secondaire s'il est réglé. */
  async creer(motif: MotifInstantane): Promise<InstantaneCree> {
    const { adapter, dossierProjet, identite } = this.depot;
    const ms = this.depot.maintenant();
    const prepare = await preparerInstantane(adapter, dossierProjet, motif, identite.user, ms);
    const zip = zipper(prepare.fichiers, ms);
    const nom = await ecrireInstantane(adapter, this.dossier, { manifeste: prepare.manifeste, zip });
    await appliquerRetention(adapter, this.dossier);
    let secondaire: InstantaneCree['secondaire'] = null;
    let destination: DestinationSecondaire | null = null;
    try {
      destination = this.secondaire();
    } catch (e) {
      secondaire = { dossier: '', erreur: e instanceof Error ? e.message : String(e) };
    }
    if (destination) {
      try {
        await ecrireInstantane(destination.adapter, destination.dossier, { manifeste: prepare.manifeste, zip });
        await appliquerRetention(destination.adapter, destination.dossier);
        secondaire = { dossier: destination.dossier, erreur: null };
      } catch (e) {
        // La copie secondaire ne doit jamais faire échouer l'instantané principal.
        secondaire = {
          dossier: destination.dossier,
          erreur: `Copie secondaire impossible vers ${destination.dossier} : ${e instanceof Error ? e.message : String(e)}`,
        };
      }
    }
    return { nom, zip: joindreChemin(this.dossier, nom + EXT_ZIP), manifeste: prepare.manifeste, secondaire };
  }

  /**
   * Instantané quotidien : seul le premier poste de la journée (`.jour-AAAA-MM-JJ` créé avec `createIfAbsent`)
   * le crée ; `null` s'il existe déjà. En cas d'échec, le marqueur est retiré pour qu'un autre poste réessaie.
   */
  async quotidien(aujourdhui: string): Promise<InstantaneCree | null> {
    const { adapter, identite } = this.depot;
    const marqueur = joindreChemin(this.dossier, `.jour-${aujourdhui}`);
    const contenu = serialiserJson({
      user: identite.user,
      poste: identite.poste,
      session: identite.session,
      ts: new Date(this.depot.maintenant()).toISOString(),
    });
    if (!(await adapter.createIfAbsent(marqueur, contenu))) return null;
    try {
      const cree = await this.creer('quotidien');
      await this.nettoyerMarqueurs(aujourdhui);
      return cree;
    } catch (e) {
      await adapter.remove(marqueur).catch(() => undefined);
      throw e;
    }
  }

  /** Retire les marqueurs `.jour-…` antérieurs à la veille (ils ne servent qu'à départager les postes du jour). */
  private async nettoyerMarqueurs(aujourdhui: string): Promise<void> {
    const veille = new Date(Date.parse(`${aujourdhui}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);
    for (const e of await this.depot.adapter.list(this.dossier)) {
      const m = /^\.jour-(\d{4}-\d{2}-\d{2})$/.exec(e.name);
      if (e.kind === 'file' && m?.[1] && m[1] < veille) await this.depot.adapter.remove(joindreChemin(this.dossier, e.name));
    }
  }

  async verifier(nom: string): Promise<VerificationInstantane> {
    const v = await verifierInstantane(this.depot.adapter, this.dossier, nom);
    return { nom: v.nom, valide: v.valide, problemes: v.problemes, manifeste: v.manifeste };
  }

  /** Contenu vérifié ; lève `InstantaneCorrompuError` si l'instantané est incomplet ou altéré. */
  async ouvrir(nom: string): Promise<InstantaneOuvert> {
    const v = await verifierInstantane(this.depot.adapter, this.dossier, nom);
    if (!v.valide || !v.manifeste) throw new InstantaneCorrompuError(nom, v.problemes);
    const textes = new Map<string, string>();
    for (const [n, octets] of v.fichiers) if (n.endsWith('.json')) textes.set(n, depuisOctets(octets));
    return { nom, manifeste: v.manifeste, textes, fichiers: v.fichiers };
  }

  /** Instantané le plus récent dont la date (manifeste) est antérieure ou égale à `date` (ISO). */
  async anterieurA(date: string): Promise<{ nom: string; manifeste: ManifesteInstantane } | null> {
    const limite = Date.parse(date);
    for (const i of await this.lister()) {
      // Le nom est à la minute (UTC) : on n'écarte que ceux clairement postérieurs.
      if (!i.complet || Date.parse(i.date) > limite) continue;
      const manifeste = await this.manifeste(i.nom);
      if (manifeste && Date.parse(manifeste.date) <= limite) return { nom: i.nom, manifeste };
    }
    return null;
  }

  /** Texte d'un fichier dans le plus récent instantané intact qui le contient (repli quand un fichier est illisible). */
  async dernierTexteValide(
    fichier: string,
    estValide: (texte: string) => boolean,
  ): Promise<{ nom: string; date: string; texte: string } | null> {
    for (const i of await this.lister()) {
      if (!i.complet) continue;
      const v = await verifierInstantane(this.depot.adapter, this.dossier, i.nom);
      const octets = v.fichiers.get(fichier);
      if (!v.valide || !v.manifeste || !octets) continue;
      const texte = depuisOctets(octets);
      if (estValide(texte)) return { nom: i.nom, date: v.manifeste.date, texte };
    }
    return null;
  }
}
