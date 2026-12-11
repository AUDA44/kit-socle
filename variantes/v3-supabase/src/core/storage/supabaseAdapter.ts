/**
 * Accès aux données du socle sur Supabase (variante V3). Même contrat que l'accès au dossier partagé : le dépôt, les
 * verrous, le journal et les sauvegardes du socle fonctionnent sans changement. Les collections sont rangées objet par
 * objet (tables `collections` et `enregistrements`, journal par déclencheur) ; les autres fichiers dans `fichiers`.
 * Les droits sont vérifiés par la base (fonctions et sécurité par ligne de `supabase/migrations/0001_socle.sql`).
 */
import { collectionsEnregistrees } from '@core/domain/collections';
import { normaliserLogin } from '@core/domain/normaliser';
import type { EntreeDossier, FichierTexte, JournalBase, StorageAdapter } from './adapter';
import { CheminInvalideError, depuisOctets, normaliserChemin, segmentsFichier, versOctets } from './adapter';
import { ErreurStockage, TypeEntreeError } from './errors';
import type { SessionDistante } from './sessionDistante';

/** Erreur renvoyée par Supabase (code PostgreSQL ou PostgREST). */
export interface ErreurRpc {
  code?: string;
  message: string;
  details?: string | null;
}

/** Partie du client Supabase utilisée par le socle (le vrai client `@supabase/supabase-js` la fournit). */
export interface ClientSupabaseSocle {
  rpc(fonction: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: ErreurRpc | null }>;
  auth: {
    signInWithPassword(identifiants: { email: string; password: string }): Promise<{ data: { session: unknown }; error: unknown }>;
    signOut(): Promise<unknown>;
    getSession(): Promise<{ data: { session: unknown } }>;
    updateUser(attributs: { password: string }): Promise<{ error: { message: string } | null }>;
  };
}

/** Erreur d'accès aux données Supabase, avec un message lisible. */
export class ErreurSupabase extends ErreurStockage {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ErreurSupabase';
    this.code = code;
  }
}

const INJOIGNABLE = 'Supabase est injoignable. Vérifiez le réseau puis réessayez.';

function versBase64(octets: Uint8Array): string {
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

function depuisBase64(texte: string): Uint8Array {
  const binaire = atob(texte.replace(/\s/g, ''));
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

/** Chemin d'un fichier (au moins un segment ; refuse les chemins dangereux). */
function cheminFichier(path: string): string {
  const { dossier, nom } = segmentsFichier(path);
  return [...dossier, nom].join('/');
}

/** Clé des objets si `chemin` est le fichier d'une collection déclarée (racine ou projet), sinon `null`. */
export function cleDeCollection(chemin: string): string | null {
  const projet = /^projets\/[^/]+\/(.+)$/.exec(chemin)?.[1];
  for (const c of collectionsEnregistrees()) {
    if (c.niveau === 'racine' ? normaliserChemin(c.fichier) === chemin : projet !== undefined && normaliserChemin(c.fichier) === projet) {
      return c.cle;
    }
  }
  return null;
}

/** Contenu rangeable objet par objet : `records` est une liste d'objets aux clés uniques. */
function contenuCollection(texte: string, cle: string): Record<string, unknown> | null {
  let valeur: unknown;
  try {
    valeur = JSON.parse(texte);
  } catch {
    return null;
  }
  if (!valeur || typeof valeur !== 'object' || Array.isArray(valeur)) return null;
  const records = (valeur as { records?: unknown }).records;
  if (!Array.isArray(records)) return null;
  const vues = new Set<string>();
  for (const r of records) {
    const id = r && typeof r === 'object' ? (r as Record<string, unknown>)[cle] : undefined;
    if (typeof id !== 'string' && typeof id !== 'number') return null;
    if (vues.has(String(id))) return null;
    vues.add(String(id));
  }
  return valeur as Record<string, unknown>;
}

export class SupabaseAdapter implements StorageAdapter {
  readonly kind = 'supabase' as const;
  private readonly client: ClientSupabaseSocle;

  constructor(client: ClientSupabaseSocle) {
    this.client = client;
  }

  /** Journal tenu par la base (déclencheur) : conservation et droit d'accès, réservés à un administrateur (migrations 0002 et 0003). */
  readonly journalBase: JournalBase = {
    purgerAvant: (instant) => this.appeler<number>('purger_journal', { p_avant: instant }, 'journal'),
    lignesDe: async (login, ids) =>
      (await this.appeler<unknown[] | null>('journal_personne', { p_login: login, p_ids: [...ids] }, 'journal')) ?? [],
  };

  private async appeler<T>(fonction: string, args: Record<string, unknown>, chemin: string): Promise<T> {
    let reponse: { data: unknown; error: ErreurRpc | null };
    try {
      reponse = await this.client.rpc(fonction, args);
    } catch {
      throw new ErreurSupabase('reseau', INJOIGNABLE);
    }
    const e = reponse.error;
    if (!e) return reponse.data as T;
    switch (e.code) {
      case 'SC409': {
        const d = JSON.parse(e.details ?? '{}') as { chemin?: string; attendu?: 'file' | 'dir' };
        throw new TypeEntreeError(d.chemin ?? chemin, d.attendu ?? 'file');
      }
      case '22023':
        throw new CheminInvalideError(chemin);
      case '28000':
      case 'PGRST301':
      case 'PGRST303':
        throw new ErreurSupabase(
          'session',
          e.message === 'premier_administrateur' && e.details ? e.details : 'Votre session a expiré : reconnectez-vous.',
        );
      case '42501':
        throw new ErreurSupabase(
          'droits',
          e.message === 'premier_administrateur' && e.details ? e.details : `Accès refusé par Supabase : ${chemin}.`,
        );
      default:
        if (!e.code) throw new ErreurSupabase('reseau', INJOIGNABLE);
        throw new ErreurSupabase(e.code, `Supabase a refusé l’opération sur ${chemin} (${e.message}).`);
    }
  }

  private async lire(path: string): Promise<{ nature: 'file' | 'dir' | null; modifie?: number; texte?: string; base64?: string } | null> {
    const chemin = cheminFichier(path);
    const r = await this.appeler<{ nature: 'file' | 'dir' | null; modifie?: number; texte?: string; base64?: string }>(
      'lire',
      { p_chemin: chemin },
      chemin,
    );
    if (r.nature === 'dir') throw new TypeEntreeError(chemin, 'file');
    return r.nature === 'file' ? r : null;
  }

  async readText(path: string): Promise<FichierTexte | null> {
    const r = await this.lire(path);
    if (!r) return null;
    return { text: r.texte ?? depuisOctets(depuisBase64(r.base64 ?? '')), lastModified: Number(r.modifie ?? 0) };
  }

  async readBinary(path: string): Promise<Uint8Array | null> {
    const r = await this.lire(path);
    if (!r) return null;
    return r.texte !== undefined ? versOctets(r.texte) : depuisBase64(r.base64 ?? '');
  }

  async writeText(path: string, text: string): Promise<void> {
    const chemin = cheminFichier(path);
    const cle = cleDeCollection(chemin);
    const contenu = cle ? contenuCollection(text, cle) : null;
    if (cle && contenu) {
      await this.appeler('ecrire_collection', { p_chemin: chemin, p_contenu: contenu, p_cle: cle }, chemin);
      return;
    }
    await this.writeBinary(chemin, versOctets(text));
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    const chemin = cheminFichier(path);
    await this.appeler('ecrire_fichier', { p_chemin: chemin, p_base64: versBase64(data) }, chemin);
  }

  async remove(path: string): Promise<void> {
    const chemin = cheminFichier(path);
    await this.appeler('supprimer', { p_chemin: chemin }, chemin);
  }

  async list(dir: string): Promise<EntreeDossier[]> {
    const chemin = normaliserChemin(dir);
    const lignes = await this.appeler<{ name: string; kind: 'file' | 'dir'; lastModified: number | null }[]>(
      'lister',
      { p_dossier: chemin },
      chemin,
    );
    return (lignes ?? []).map((l) =>
      l.kind === 'file' && l.lastModified !== null
        ? { name: l.name, kind: 'file', lastModified: Number(l.lastModified) }
        : { name: l.name, kind: l.kind },
    );
  }

  async exists(path: string): Promise<boolean> {
    const chemin = normaliserChemin(path);
    if (!chemin) return true;
    return (await this.appeler<string | null>('nature', { p_chemin: chemin }, chemin)) !== null;
  }

  async createIfAbsent(path: string, text: string): Promise<boolean> {
    const chemin = cheminFichier(path);
    // Fichier d'une collection (création initiale par l'assistant) : rangé objet par objet. Les verrous, eux, passent
    // par la création atomique ci-dessous.
    const cle = cleDeCollection(chemin);
    const contenu = cle ? contenuCollection(text, cle) : null;
    if (cle && contenu) {
      if (await this.exists(chemin)) return false;
      await this.appeler('ecrire_collection', { p_chemin: chemin, p_contenu: contenu, p_cle: cle }, chemin);
      return true;
    }
    return this.appeler<boolean>('creer_fichier_si_absent', { p_chemin: chemin, p_base64: versBase64(versOctets(text)) }, chemin);
  }
}

/**
 * Session Supabase Auth : l'identifiant du socle (« marie ») se connecte avec l'adresse « marie@<domaine> »
 * (VITE_DOMAINE_COMPTES) ; un identifiant qui contient déjà « @ » est utilisé tel quel.
 */
export class SessionSupabase implements SessionDistante {
  private readonly client: ClientSupabaseSocle;
  private readonly domaine: string | undefined;
  private active = false;

  constructor(client: ClientSupabaseSocle, domaine: string | undefined) {
    this.client = client;
    this.domaine = domaine;
  }

  /** Reprend la session conservée par Supabase sur ce poste (rechargement de la page). */
  async restaurer(): Promise<this> {
    try {
      this.active = Boolean((await this.client.auth.getSession()).data.session);
    } catch {
      this.active = false;
    }
    return this;
  }

  adresse(login: string): string {
    const l = login.trim().toLowerCase();
    if (l.includes('@')) return l;
    if (!this.domaine)
      throw new ErreurSupabase('configuration', 'Configuration incomplète : renseignez VITE_DOMAINE_COMPTES dans .env.local.');
    return `${normaliserLogin(l)}@${this.domaine.toLowerCase()}`;
  }

  async ouvrir(login: string, motDePasse: string): Promise<boolean> {
    let r: { data: { session: unknown }; error: unknown };
    try {
      r = await this.client.auth.signInWithPassword({ email: this.adresse(login), password: motDePasse });
    } catch (e) {
      if (e instanceof ErreurSupabase) throw e;
      throw new ErreurSupabase('reseau', INJOIGNABLE);
    }
    this.active = !r.error && Boolean(r.data.session);
    return this.active;
  }

  preparerInstallation(login: string, motDePasse: string): Promise<boolean> {
    return this.ouvrir(login, motDePasse);
  }

  async fermer(): Promise<void> {
    this.active = false;
    await Promise.resolve(this.client.auth.signOut()).catch(() => undefined);
  }

  ouverte(): boolean {
    return this.active;
  }

  async changerMotDePasse(login: string, actuel: string, nouveau: string): Promise<void> {
    if (!(await this.ouvrir(login, actuel))) throw new Error('Le mot de passe actuel est incorrect.');
    const { error } = await this.client.auth.updateUser({ password: nouveau });
    if (error) throw new Error(`Supabase a refusé le nouveau mot de passe : ${error.message}`);
  }
}
