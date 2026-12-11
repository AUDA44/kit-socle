/**
 * Copies avant écriture (niveau 1, D17) : `_backups/fichiers/<collection>/<AAAAMMJJ-HHmmss>.json`,
 * copie brute du fichier tel qu'avant chaque écriture ; 50 copies conservées par collection.
 */
import { joindreChemin, type StorageAdapter } from './adapter';
import { PermissionRefuseeError } from './errors';

export const COPIES_MAX = 50;

export interface CopieFichier {
  nom: string;
  chemin: string;
  /** Horodatage ISO (UTC) de la copie. */
  date: string;
  /** Rang dans la même seconde (0 pour la première copie). */
  rang: number;
}

const RE_COPIE = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(?:_(\d+))?\.json$/;

/** Horodatage de nom de copie, en UTC : `20261020-091503`. */
export function horodatageCopie(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(
    d.getUTCMinutes(),
  )}${p(d.getUTCSeconds())}`;
}

export function dossierCopies(dossier: string, collection: string): string {
  return joindreChemin(dossier, '_backups', 'fichiers', collection);
}

/** Copie décrite par son nom de fichier, `null` si le nom n'est pas celui d'une copie. */
export function lireNomCopie(nom: string, dossier: string): CopieFichier | null {
  const m = RE_COPIE.exec(nom);
  if (!m) return null;
  const [, a, mo, j, h, mi, s, rang] = m;
  const date = `${a}-${mo}-${j}T${h}:${mi}:${s}.000Z`;
  if (Number.isNaN(Date.parse(date))) return null;
  return { nom, chemin: joindreChemin(dossier, nom), date, rang: rang === undefined ? 0 : Number(rang) };
}

const comparerCopies = (a: CopieFichier, b: CopieFichier) => (a.date === b.date ? b.rang - a.rang : a.date < b.date ? 1 : -1);

/** Copies d'une collection, de la plus récente à la plus ancienne. */
export async function listerCopies(adapter: StorageAdapter, dossier: string, collection: string): Promise<CopieFichier[]> {
  const rep = dossierCopies(dossier, collection);
  const entrees = await adapter.list(rep);
  return entrees
    .filter((e) => e.kind === 'file')
    .map((e) => lireNomCopie(e.name, rep))
    .filter((c): c is CopieFichier => c !== null)
    .sort(comparerCopies);
}

/** Refus d'accès du service (V2 : 403, V3 : 42501) ou du dossier (V1). */
const estRefus = (erreur: unknown) =>
  erreur instanceof PermissionRefuseeError || (erreur instanceof Error && /accès refusé|acces_refuse|42501|403/i.test(erreur.message));

/** Supprime les copies au-delà des `max` plus récentes ; renvoie les chemins supprimés. */
export async function rotationCopies(
  adapter: StorageAdapter,
  dossier: string,
  collection: string,
  max: number = COPIES_MAX,
): Promise<string[]> {
  const copies = await listerCopies(adapter, dossier, collection);
  const aSupprimer = copies.slice(max).map((c) => c.chemin);
  const supprimees: string[] = [];
  for (const chemin of aSupprimer) {
    try {
      await adapter.remove(chemin);
      supprimees.push(chemin);
    } catch (erreur) {
      // V2/V3 : seul un administrateur supprime les copies du fichier des comptes ; la rotation se fera à sa prochaine écriture.
      if (estRefus(erreur)) break;
      throw erreur;
    }
  }
  return supprimees;
}

/**
 * Copie brute `texte` (contenu du fichier avant écriture) puis applique la rotation.
 * Plusieurs copies dans la même seconde : suffixe `_2`, `_3`… (jamais d'écrasement).
 */
export async function copierAvantEcriture(
  adapter: StorageAdapter,
  dossier: string,
  collection: string,
  texte: string,
  ms: number,
  max: number = COPIES_MAX,
): Promise<string> {
  const rep = dossierCopies(dossier, collection);
  const base = horodatageCopie(ms);
  for (let rang = 0; ; rang++) {
    const chemin = joindreChemin(rep, rang === 0 ? `${base}.json` : `${base}_${rang + 1}.json`);
    if (await adapter.createIfAbsent(chemin, texte)) {
      await rotationCopies(adapter, dossier, collection, max);
      return chemin;
    }
  }
}

/**
 * Copie la plus récente dont le contenu est valide selon `estValide` (JSON lisible et conforme au schéma),
 * avec son texte ; `null` s'il n'y en a aucune.
 */
export async function derniereCopieValide(
  adapter: StorageAdapter,
  dossier: string,
  collection: string,
  estValide: (texte: string) => boolean,
): Promise<{ copie: CopieFichier; texte: string } | null> {
  for (const copie of await listerCopies(adapter, dossier, collection)) {
    const lu = await adapter.readText(copie.chemin);
    if (lu && estValide(lu.text)) return { copie, texte: lu.text };
  }
  return null;
}
