/**
 * Journal des modifications (niveau 3, D17) : `_journal/AAAA-MM.ndjson`, une ligne JSON par objet modifié,
 * avec l'état avant / après (diff champ à champ pour une modification). Ajout sous verrou `journal`.
 */
import { ligneJournalSchema, valider } from '@core/domain/schemas';
import type { ActionJournal, LigneJournal, ValeurJson } from '@core/domain/types';
import { joindreChemin, type StorageAdapter } from './adapter';

export type ActionDiff = Extract<ActionJournal, 'create' | 'update' | 'delete'>;

/** Changement d'un objet : objet entier pour une création / suppression, champs modifiés seulement sinon. */
export interface Changement {
  id: string;
  action: ActionDiff;
  avant: ValeurJson;
  apres: ValeurJson;
}

type Objet = Record<string, unknown>;

const estObjet = (v: unknown): v is Objet => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Égalité profonde de valeurs JSON (ordre des clés indifférent). */
export function egal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => egal(v, b[i]));
  }
  if (estObjet(a) && estObjet(b)) {
    const ca = Object.keys(a).filter((k) => a[k] !== undefined);
    const cb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ca.length === cb.length && ca.every((k) => Object.prototype.hasOwnProperty.call(b, k) && egal(a[k], b[k]));
  }
  return false;
}

/** Copie JSON (supprime les `undefined`). */
function copieJson<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

/**
 * Diff champ à champ de deux objets : `{ avant, apres }` ne contiennent que les champs modifiés
 * (un champ supprimé vaut `null` dans `apres`, un champ ajouté vaut `null` dans `avant`) ; `null` si identiques.
 */
export function diffObjets(avant: Objet, apres: Objet): { avant: Objet; apres: Objet } | null {
  const champs = new Set([...Object.keys(avant), ...Object.keys(apres)]);
  const a: Objet = {};
  const b: Objet = {};
  for (const champ of champs) {
    const va = avant[champ];
    const vb = apres[champ];
    if (va === undefined && vb === undefined) continue;
    if (!egal(va, vb)) {
      a[champ] = va === undefined ? null : copieJson(va);
      b[champ] = vb === undefined ? null : copieJson(vb);
    }
  }
  return Object.keys(a).length === 0 ? null : { avant: a, apres: b };
}

/** Changements entre deux listes d'objets identifiés par `cle` (ordre : créations / modifications puis suppressions). */
export function diffCollections<T>(avant: readonly T[], apres: readonly T[], cle: (objet: T) => string): Changement[] {
  const anciens = new Map(avant.map((o) => [cle(o), o]));
  const nouveaux = new Set<string>();
  const changements: Changement[] = [];
  for (const o of apres) {
    const id = cle(o);
    nouveaux.add(id);
    const ancien = anciens.get(id);
    if (ancien === undefined) {
      changements.push({ id, action: 'create', avant: null, apres: copieJson(o) as ValeurJson });
      continue;
    }
    const d = diffObjets(ancien as Objet, o as Objet);
    if (d) changements.push({ id, action: 'update', avant: d.avant, apres: d.apres });
  }
  for (const [id, o] of anciens) {
    if (!nouveaux.has(id)) changements.push({ id, action: 'delete', avant: copieJson(o) as ValeurJson, apres: null });
  }
  return changements;
}

/** Nom du fichier journal d'un horodatage ISO : `2026-10.ndjson`. */
export function fichierJournalDe(ts: string): string {
  return `${ts.slice(0, 7)}.ndjson`;
}

export function dossierJournal(dossier: string): string {
  return joindreChemin(dossier, '_journal');
}

export interface FiltreJournal {
  /** Horodatage ISO minimal (inclus). */
  depuis?: string;
  /** Horodatage ISO maximal (inclus). */
  jusqua?: string;
  collection?: string | readonly string[];
  id?: string;
  user?: string;
  action?: ActionJournal | readonly ActionJournal[];
  /** Recherche libre (sans casse) dans l'identifiant, l'utilisateur et le motif. */
  texte?: string;
}

export interface LectureJournal {
  lignes: LigneJournal[];
  /** Lignes illisibles ignorées (édition manuelle). */
  invalides: number;
}

const RE_MOIS = /^(\d{4}-\d{2})\.ndjson$/;

const dans = <T>(valeur: T, filtre: T | readonly T[] | undefined): boolean =>
  filtre === undefined || (Array.isArray(filtre) ? (filtre as readonly T[]).includes(valeur) : filtre === valeur);

/** Vrai si la ligne passe le filtre. */
export function correspond(ligne: LigneJournal, filtre: FiltreJournal): boolean {
  if (filtre.depuis !== undefined && Date.parse(ligne.ts) < Date.parse(filtre.depuis)) return false;
  if (filtre.jusqua !== undefined && Date.parse(ligne.ts) > Date.parse(filtre.jusqua)) return false;
  if (!dans(ligne.collection, filtre.collection)) return false;
  if (filtre.id !== undefined && ligne.id !== filtre.id) return false;
  if (filtre.user !== undefined && ligne.user !== filtre.user) return false;
  if (!dans(ligne.action, filtre.action)) return false;
  if (filtre.texte) {
    const t = filtre.texte.toLowerCase();
    if (![ligne.id, ligne.user, ligne.motif ?? ''].some((v) => v.toLowerCase().includes(t))) return false;
  }
  return true;
}

/** Journal d'un dossier (projet ou racine). */
export class Journal {
  constructor(
    private readonly adapter: StorageAdapter,
    /** Dossier technique qui contient `_journal/`. */
    readonly dossier: string,
    /** Exécute l'ajout sous le verrou du journal (plusieurs collections partagent le même fichier mensuel). */
    private readonly verrouiller: <T>(fn: () => Promise<T>) => Promise<T>,
  ) {}

  /** Ajoute des lignes (regroupées par mois) sans jamais réécrire les lignes existantes. */
  async ajouter(lignes: readonly LigneJournal[]): Promise<void> {
    if (lignes.length === 0) return;
    const parFichier = new Map<string, LigneJournal[]>();
    for (const l of lignes) {
      const chemin = joindreChemin(dossierJournal(this.dossier), fichierJournalDe(l.ts));
      parFichier.set(chemin, [...(parFichier.get(chemin) ?? []), l]);
    }
    await this.verrouiller(async () => {
      for (const [chemin, ajout] of parFichier) {
        const existant = (await this.adapter.readText(chemin))?.text ?? '';
        const prefixe = existant === '' || existant.endsWith('\n') ? existant : `${existant}\n`;
        await this.adapter.writeText(chemin, prefixe + ajout.map((l) => JSON.stringify(l)).join('\n') + '\n');
      }
    });
  }

  /** Mois disponibles (`2026-10`), du plus ancien au plus récent. */
  async mois(): Promise<string[]> {
    const entrees = await this.adapter.list(dossierJournal(this.dossier));
    return entrees
      .filter((e) => e.kind === 'file')
      .map((e) => RE_MOIS.exec(e.name)?.[1])
      .filter((m): m is string => m !== undefined)
      .sort();
  }

  /** Lignes filtrées, triées par horodatage croissant (seuls les mois utiles sont lus). */
  async lire(filtre: FiltreJournal = {}): Promise<LectureJournal> {
    const moisMin = filtre.depuis ? new Date(Date.parse(filtre.depuis)).toISOString().slice(0, 7) : null;
    const moisMax = filtre.jusqua ? new Date(Date.parse(filtre.jusqua)).toISOString().slice(0, 7) : null;
    const lignes: LigneJournal[] = [];
    let invalides = 0;
    for (const m of await this.mois()) {
      if ((moisMin && m < moisMin) || (moisMax && m > moisMax)) continue;
      const texte = (await this.adapter.readText(joindreChemin(dossierJournal(this.dossier), `${m}.ndjson`)))?.text ?? '';
      for (const brute of texte.split('\n')) {
        if (brute.trim() === '') continue;
        let valeur: unknown;
        try {
          valeur = JSON.parse(brute) as unknown;
        } catch {
          invalides++;
          continue;
        }
        const r = valider(ligneJournalSchema, valeur);
        if (!r.ok) {
          invalides++;
          continue;
        }
        if (correspond(r.donnees, filtre)) lignes.push(r.donnees);
      }
    }
    lignes.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    return { lignes, invalides };
  }
}
