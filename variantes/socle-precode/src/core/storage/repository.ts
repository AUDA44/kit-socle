/**
 * Dépôt : chemin d'écriture unique des fichiers JSON (ARCHITECTURE §Dépôt).
 * `load` lit, migre, valide (Zod) et met en cache ; `mutate` applique une mutation pure sous verrou,
 * avec contrôle de version et rejeu (3 tentatives), copie avant écriture, écriture, journal, événements.
 * Un fichier illisible ou non conforme n'est jamais écrasé (`FichierInvalideError`).
 */
import type { z } from 'zod';
import { CLES_COLLECTIONS, collectionsEnregistrees, FICHIERS_COLLECTIONS, SCHEMAS_COLLECTIONS } from '@core/domain/collections';
import { cheminZod, erreursFr, formaterErreurs, valider } from '@core/domain/schemas';
import { fichierProjetSchema } from '@core/projet/data/schema';
import type { FichierProjet } from '@core/projet/domain/types';
import { collectionVide, fichierProjetInitial } from '@core/projet/domain/projet';
import type { ActionJournal, FichierCollection, LigneJournal, NomCollection, RecordsParCollection } from '@core/domain/types';
import { joindreChemin, segmentsFichier, serialiserJson, type StorageAdapter } from './adapter';
import { copierAvantEcriture, COPIES_MAX, derniereCopieValide, listerCopies, type CopieFichier } from './backups';
import {
  analyserJson,
  AucuneCopieError,
  ConflitVersionError,
  DonneesInvalidesError,
  FichierInvalideError,
  ligneDePosition,
  VerrouOccupeError,
  ErreurStockage,
} from './errors';
import type { Identite } from './identite';
import { diffCollections, diffObjets, Journal, type Changement } from './journal';
import { GestionnaireVerrous, type CibleVerrou, type ContenuVerrou, type EtatVerrou, type OptionsVerrous } from './locks';
import { migrer } from './migrations';

/** Fichier géré par le dépôt : une collection à `records`, ou `projet.json` (référentiels). */
export type CleFichier = NomCollection | 'projet';

export type DonneesDe<C extends CleFichier> = C extends NomCollection ? FichierCollection<RecordsParCollection[C]> : FichierProjet;

/** Fonction pure : elle peut être rejouée sur une donnée plus fraîche en cas de conflit. */
export type Mutation<C extends CleFichier> = (donnees: DonneesDe<C>) => DonneesDe<C>;

export interface MetaMutation {
  /** Action journalisée à la place de create / update / delete (import Excel, restauration). */
  action?: Extract<ActionJournal, 'import' | 'restore'>;
  motif?: string;
}

export interface ResultatMutation<C extends CleFichier> {
  donnees: DonneesDe<C>;
  version: number;
  changements: Changement[];
  /** Nombre d'applications de la mutation (1 sans conflit). */
  tentatives: number;
  /** Faux si la mutation ne changeait rien (aucune écriture). */
  ecrit: boolean;
}

export const TENTATIVES_MAX = 3;

/** Fichiers communs à tous les projets (collections de niveau racine) : seuls chargés pour un compte qui ne lit pas le projet. */
export function clesRacine(): CleFichier[] {
  return collectionsEnregistrees()
    .filter((c) => c.niveau === 'racine')
    .map((c) => c.nom);
}

/** Tous les fichiers gérés (collections du registre actif), dans l'ordre de chargement. */
export function clesFichiers(): CleFichier[] {
  const collections = collectionsEnregistrees();
  return [
    ...collections.filter((c) => c.niveau === 'racine').map((c) => c.nom),
    'projet',
    ...collections.filter((c) => c.niveau === 'projet').map((c) => c.nom),
  ];
}

export type EvenementDepot =
  | { type: 'charge'; cle: CleFichier; version: number }
  | { type: 'ecrit'; cle: CleFichier; version: number; changements: Changement[] }
  | {
      type: 'externe';
      cle: CleFichier;
      ancienneVersion: number;
      version: number;
      ancienUpdatedAt: string;
      updatedAt: string;
      updatedBy: string;
    }
  | { type: 'invalide'; cle: CleFichier; fichier: string; erreur: Error }
  | { type: 'verrou-attente'; cle: string; fichier: string; verrou: ContenuVerrou | null; ecouleMs: number }
  | { type: 'verrou-occupe'; cle: CleFichier; erreur: VerrouOccupeError }
  | { type: 'deverrouille'; cle: CleFichier; verrou: ContenuVerrou | null }
  | { type: 'restaure'; cle: CleFichier; version: number; source: string };

export interface OptionsDepot {
  adapter: StorageAdapter;
  /** Dossier du projet (`projets/DEMO-2026`). */
  dossierProjet: string;
  identite: Identite;
  horloge?: () => number;
  verrous?: Omit<OptionsVerrous, 'horloge' | 'onAttente'>;
  copiesMax?: number;
}

interface EntreeCache {
  donnees: FichierCollection<unknown> | FichierProjet;
  version: number;
  updatedAt: string;
  /** `null` après une écriture locale (inconnu jusqu'à la prochaine relecture). */
  lastModified: number | null;
}

/** Changement d'un fichier par un autre poste, détecté par `verifierChangements`. */
export interface ChangementExterne {
  cle: CleFichier;
  ancienneVersion: number;
  version: number;
  ancienUpdatedAt: string;
  updatedAt: string;
  updatedBy: string;
}

type SchemaFichier = z.ZodType<unknown, unknown>;

function schemaDe(cle: CleFichier): SchemaFichier {
  if (cle === 'projet') return fichierProjetSchema;
  const schema: SchemaFichier | undefined = SCHEMAS_COLLECTIONS[cle];
  if (!schema) throw new Error(`Collection « ${cle} » non déclarée par un module actif.`);
  return schema;
}

/** Chemin d'un fichier relatif à la racine. */
export function cheminFichier(cle: CleFichier, dossierProjet: string): string {
  if (cle === 'projet') return joindreChemin(dossierProjet, 'projet.json');
  const f: { niveau: 'racine' | 'projet'; chemin: string } | undefined = FICHIERS_COLLECTIONS[cle];
  if (!f) throw new Error(`Collection « ${cle} » non déclarée par un module actif.`);
  return f.niveau === 'racine' ? joindreChemin(f.chemin) : joindreChemin(dossierProjet, f.chemin);
}

/** Dossier technique (verrous, copies, journal) : celui du fichier (`_admin` pour users.json, racine pour projets.json). */
export function dossierTechnique(chemin: string): string {
  return segmentsFichier(chemin).dossier.join('/');
}

/** Fichier géré correspondant à un nom de fichier du dossier du projet (`tickets.json` → `tickets`), `null` sinon. */
export function cleDuFichierProjet(nom: string): CleFichier | null {
  const n = joindreChemin(nom);
  if (n === 'projet.json') return 'projet';
  for (const c of collectionsEnregistrees()) {
    if (c.niveau === 'projet' && joindreChemin(c.fichier) === n) return c.nom;
  }
  return null;
}

const CLES_OBJET = ['ref', 'code', 'id', 'login'] as const;

/** Ligne (1-based) d'un problème de schéma, retrouvée dans le texte d'après l'objet et le champ fautifs. */
export function ligneDuProbleme(texte: string, donnees: unknown, chemin: readonly (string | number)[]): number | null {
  let depart = 0;
  let i = 0;
  if (chemin[0] === 'records' && typeof chemin[1] === 'number' && donnees && typeof donnees === 'object') {
    const records = (donnees as { records?: unknown }).records;
    const objet: unknown = Array.isArray(records) ? records[chemin[1]] : undefined;
    let trouve = false;
    if (objet && typeof objet === 'object') {
      for (const cle of CLES_OBJET) {
        const v = (objet as Record<string, unknown>)[cle];
        if (typeof v !== 'string') continue;
        const re = new RegExp(`"${cle}"\\s*:\\s*${JSON.stringify(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
        const m = re.exec(texte);
        if (m) {
          // Début de l'objet : dernière accolade ouvrante avant la clé.
          depart = Math.max(0, texte.lastIndexOf('{', m.index));
          trouve = true;
          break;
        }
      }
    }
    if (!trouve) {
      const m = /"records"\s*:/.exec(texte);
      if (!m) return null;
      depart = m.index;
      return ligneDePosition(texte, depart);
    }
    i = 2;
  }
  const champ = chemin.slice(i).find((p): p is string => typeof p === 'string');
  if (champ !== undefined) {
    const pos = texte.indexOf(`"${champ}"`, depart);
    if (pos >= 0) return ligneDePosition(texte, pos);
  }
  return ligneDePosition(texte, depart);
}

/** Lit un fichier : JSON, migration, schéma. Lève `FichierInvalideError` (avec la ligne) s'il est invalide. */
export function analyserFichier<C extends CleFichier>(cle: C, texte: string, fichier: string): DonneesDe<C> {
  const brut = analyserJson(texte, fichier);
  const { donnees } = migrer(brut, fichier);
  const r = schemaDe(cle).safeParse(donnees, { error: erreursFr });
  if (!r.success) {
    const premier = r.error.issues[0];
    const ligne = premier ? ligneDuProbleme(texte, donnees, cheminZod(premier.path)) : null;
    throw new FichierInvalideError(fichier, formaterErreurs(r.error, donnees), ligne);
  }
  return r.data as DonneesDe<C>;
}

const ENTETE = ['collection', 'schema', 'version', 'updatedAt', 'updatedBy'];

function sansEntete(d: object): Record<string, unknown> {
  const copie: Record<string, unknown> = { ...(d as Record<string, unknown>) };
  for (const k of ENTETE) delete copie[k];
  return copie;
}

/** Changements objet par objet entre deux états d'un fichier. */
export function changementsFichier(cle: CleFichier, avant: object, apres: object): Changement[] {
  if (cle === 'projet') {
    const d = diffObjets(sansEntete(avant), sansEntete(apres));
    return d ? [{ id: 'projet', action: 'update', avant: d.avant, apres: d.apres }] : [];
  }
  const champ = CLES_COLLECTIONS[cle];
  const cleDe = (o: Record<string, unknown>) => String(o[champ]);
  const records = (d: object) => ((d as { records?: unknown }).records ?? []) as Record<string, unknown>[];
  const changements = diffCollections(records(avant), records(apres), cleDe);
  const autres = diffObjets({ ...sansEntete(avant), records: undefined }, { ...sansEntete(apres), records: undefined });
  if (autres) changements.push({ id: cle, action: 'update', avant: autres.avant, apres: autres.apres });
  return changements;
}

export class Depot {
  readonly adapter: StorageAdapter;
  readonly dossierProjet: string;
  readonly identite: Identite;
  readonly verrous: GestionnaireVerrous;
  private readonly horloge: () => number;
  private readonly copiesMax: number;
  private readonly cache = new Map<CleFichier, EntreeCache>();
  private readonly invalides = new Map<CleFichier, { erreur: Error; lastModified: number }>();
  private readonly journaux = new Map<string, Journal>();
  private readonly files = new Map<CleFichier, Promise<unknown>>();
  private readonly ecouteurs = new Set<(e: EvenementDepot) => void>();

  constructor(options: OptionsDepot) {
    this.adapter = options.adapter;
    this.dossierProjet = options.dossierProjet;
    this.identite = options.identite;
    this.horloge = options.horloge ?? Date.now;
    this.copiesMax = options.copiesMax ?? COPIES_MAX;
    this.verrous = new GestionnaireVerrous(options.adapter, options.identite, {
      ...options.verrous,
      horloge: this.horloge,
      onAttente: ({ cible, verrou, ecouleMs }) =>
        this.emettre({ type: 'verrou-attente', cle: cible.nom, fichier: cible.fichier, verrou, ecouleMs }),
    });
  }

  // ───────────── Emplacements ─────────────

  chemin(cle: CleFichier): string {
    return cheminFichier(cle, this.dossierProjet);
  }

  /** Captures immuables : une reprise identique est sans effet, un contenu différent n'est jamais écrasé. */
  async conserverCapture(chemin: string, octets: Uint8Array): Promise<void> {
    if (!/^captures\/(?:ANO|DEM)-\d+\/photo_[a-z0-9]{8}\.(?:png|jpg|webp)$/.test(chemin)) {
      throw new ErreurStockage('Le chemin de la photo est invalide.');
    }
    const cible = joindreChemin(this.dossierProjet, chemin);
    const nom = chemin.split('/').pop()!.replace('.', '_');
    await this.verrous.withLock({ dossier: this.dossierProjet, nom, fichier: chemin }, async () => {
      const actuel = await this.adapter.readBinary(cible);
      if (actuel) {
        if (actuel.length === octets.length && actuel.every((octet, index) => octet === octets[index])) return;
        throw new ErreurStockage(`La photo ${chemin} existe avec un contenu différent. Rien n’a été remplacé.`);
      }
      await this.adapter.writeBinary(cible, octets);
    });
  }

  /** Libellé du fichier dans les messages (« tickets.json »). */
  fichier(cle: CleFichier): string {
    return segmentsFichier(this.chemin(cle)).nom;
  }

  dossier(cle: CleFichier): string {
    return dossierTechnique(this.chemin(cle));
  }

  cibleVerrou(cle: CleFichier): CibleVerrou {
    return { dossier: this.dossier(cle), nom: cle, fichier: this.fichier(cle) };
  }

  /** Journal du dossier technique d'un fichier (celui du projet pour les fichiers du projet). */
  journal(cle: CleFichier = 'projet'): Journal {
    const dossier = this.dossier(cle);
    let j = this.journaux.get(dossier);
    if (!j) {
      const cible: CibleVerrou = { dossier, nom: 'journal', fichier: 'le journal' };
      j = new Journal(this.adapter, dossier, (fn) => this.verrous.withLock(cible, fn));
      this.journaux.set(dossier, j);
    }
    return j;
  }

  // ───────────── Événements ─────────────

  on(ecouteur: (e: EvenementDepot) => void): () => void {
    this.ecouteurs.add(ecouteur);
    return () => this.ecouteurs.delete(ecouteur);
  }

  private emettre(e: EvenementDepot): void {
    for (const ecouteur of this.ecouteurs) ecouteur(e);
  }

  // ───────────── Lecture ─────────────

  /** Instant courant selon l'horloge du dépôt (simulable dans les tests). */
  maintenant(): number {
    return this.horloge();
  }

  private maintenantIso(): string {
    return new Date(this.horloge()).toISOString();
  }

  private initial(cle: CleFichier): FichierCollection<unknown> | FichierProjet {
    return cle === 'projet'
      ? fichierProjetInitial(this.maintenantIso(), this.identite.user)
      : collectionVide(cle, this.maintenantIso(), this.identite.user);
  }

  /** Lecture disque : fichier absent = collection vide (version 0). */
  private async lireDisque<C extends CleFichier>(
    cle: C,
  ): Promise<{ donnees: DonneesDe<C>; texte: string | null; lastModified: number | null }> {
    const lu = await this.adapter.readText(this.chemin(cle));
    if (!lu) return { donnees: this.initial(cle) as DonneesDe<C>, texte: null, lastModified: null };
    try {
      const donnees = analyserFichier(cle, lu.text, this.fichier(cle));
      if (this.invalides.delete(cle)) this.emettre({ type: 'charge', cle, version: donnees.version });
      return { donnees, texte: lu.text, lastModified: lu.lastModified };
    } catch (e) {
      const erreur = e instanceof Error ? e : new Error(String(e));
      this.invalides.set(cle, { erreur, lastModified: lu.lastModified });
      this.emettre({ type: 'invalide', cle, fichier: this.fichier(cle), erreur });
      throw erreur;
    }
  }

  private mettreEnCache(cle: CleFichier, donnees: DonneesDe<CleFichier>, lastModified: number | null): void {
    this.cache.set(cle, { donnees, version: donnees.version, updatedAt: donnees.updatedAt, lastModified });
  }

  /** Donnée en cache, sans lecture. */
  enCache<C extends CleFichier>(cle: C): DonneesDe<C> | null {
    return (this.cache.get(cle)?.donnees as DonneesDe<C> | undefined) ?? null;
  }

  /** Erreur de lecture courante d'un fichier (illisible ou non conforme), `null` s'il est valide. */
  erreur(cle: CleFichier): Error | null {
    return this.invalides.get(cle)?.erreur ?? null;
  }

  /** Lit, valide et met en cache (`recharger` : ignore le cache). */
  async load<C extends CleFichier>(cle: C, options: { recharger?: boolean } = {}): Promise<DonneesDe<C>> {
    const cache = this.enCache(cle);
    if (cache && !options.recharger) return cache;
    return this.enFile(cle, async () => {
      const { donnees, lastModified } = await this.lireDisque(cle);
      this.mettreEnCache(cle, donnees, lastModified);
      this.emettre({ type: 'charge', cle, version: donnees.version });
      return donnees;
    });
  }

  /** Charge tous les fichiers (contrôle d'intégrité au démarrage) ; les fichiers invalides sont listés, pas levés. */
  async chargerTout(cles: readonly CleFichier[] = clesFichiers()): Promise<{ invalides: { cle: CleFichier; erreur: Error }[] }> {
    const invalides: { cle: CleFichier; erreur: Error }[] = [];
    for (const cle of cles) {
      try {
        await this.load(cle, { recharger: true });
      } catch (e) {
        invalides.push({ cle, erreur: e instanceof Error ? e : new Error(String(e)) });
      }
    }
    return { invalides };
  }

  // ───────────── Écriture ─────────────

  /** Sérialise les opérations d'un même fichier dans cet onglet. */
  private enFile<T>(cle: CleFichier, fn: () => Promise<T>): Promise<T> {
    const precedent = this.files.get(cle) ?? Promise.resolve();
    const suivant = precedent.then(fn, fn);
    this.files.set(
      cle,
      suivant.catch(() => undefined),
    );
    return suivant;
  }

  private async sousVerrou<T>(cle: CleFichier, fn: () => Promise<T>): Promise<T> {
    try {
      return await this.verrous.withLock(this.cibleVerrou(cle), fn);
    } catch (e) {
      if (e instanceof VerrouOccupeError) this.emettre({ type: 'verrou-occupe', cle, erreur: e });
      throw e;
    }
  }

  /**
   * Applique `mutation` : verrou → relecture (rejeu si la version a changé) → copie avant écriture → écriture
   * `version + 1` → journal (une ligne par objet modifié, avant / après) → libération → événement `ecrit`.
   */
  mutate<C extends CleFichier>(cle: C, mutation: Mutation<C>, meta: MetaMutation = {}): Promise<ResultatMutation<C>> {
    return this.enFile(cle, () =>
      this.sousVerrou(cle, async () => {
        const chemin = this.chemin(cle);
        const fichier = this.fichier(cle);
        let derniereVersion = this.cache.get(cle)?.version ?? 0;
        for (let tentative = 1; tentative <= TENTATIVES_MAX; tentative++) {
          const disque = await this.lireDisque(cle);
          const base = disque.donnees;
          const enCache = this.cache.get(cle);
          if (enCache && enCache.version !== base.version) {
            // Modifié par un autre poste depuis notre dernière lecture : la mutation s'applique à la donnée fraîche.
            this.mettreEnCache(cle, base, disque.lastModified);
          }
          derniereVersion = base.version;
          const candidat = mutation(structuredClone(base));
          const r = valider(schemaDe(cle), candidat, fichier);
          if (!r.ok) throw new DonneesInvalidesError(fichier, r.erreurs);
          const valide = r.donnees as DonneesDe<C>;
          const changements = changementsFichier(cle, base, valide);
          if (cle === 'users' && changements.some((changement) => changement.action === 'create')) {
            const journal = await this.journal('users').lire();
            if (journal.invalides)
              throw new ErreurStockage('Le journal des comptes est illisible. Impossible de vérifier les identifiants supprimés.');
            const retires = new Set(journal.lignes.filter((ligne) => ligne.action === 'delete').map((ligne) => ligne.id));
            const reutilise = changements.find((changement) => changement.action === 'create' && retires.has(changement.id));
            if (reutilise)
              throw new ErreurStockage(
                `L’identifiant ${reutilise.id} appartient à un compte supprimé. Choisissez un nouvel identifiant pour ne pas récupérer son historique personnel.`,
              );
          }
          if (changements.length === 0 && disque.texte !== null) {
            this.mettreEnCache(cle, base, disque.lastModified);
            return { donnees: base, version: base.version, changements, tentatives: tentative, ecrit: false };
          }

          // Contrôle de version juste avant d'écrire : un poste qui a forcé notre verrou a pu écrire entre-temps.
          const relu = await this.adapter.readText(chemin);
          if ((relu?.text ?? null) !== disque.texte) continue;

          const maintenant = this.horloge();
          const ts = new Date(maintenant).toISOString();
          if (disque.texte !== null) {
            await copierAvantEcriture(this.adapter, this.dossier(cle), cle, disque.texte, maintenant, this.copiesMax);
          }
          const ecrit = {
            ...valide,
            version: base.version + 1,
            updatedAt: ts,
            updatedBy: this.identite.user,
          } as DonneesDe<C>;
          await this.adapter.writeText(chemin, serialiserJson(ecrit));
          await this.journal(cle).ajouter(this.lignesJournal(cle, changements, ts, meta));
          this.mettreEnCache(cle, ecrit, null);
          this.emettre({ type: 'ecrit', cle, version: ecrit.version, changements });
          return { donnees: ecrit, version: ecrit.version, changements, tentatives: tentative, ecrit: true };
        }
        const actuel = await this.adapter.readText(chemin);
        let trouvee = derniereVersion;
        try {
          if (actuel) trouvee = analyserFichier(cle, actuel.text, fichier).version;
        } catch {
          // Version illisible : on signale la dernière connue.
        }
        throw new ConflitVersionError(fichier, derniereVersion, trouvee);
      }),
    );
  }

  private lignesJournal(cle: CleFichier, changements: readonly Changement[], ts: string, meta: MetaMutation): LigneJournal[] {
    // Comptes : jamais d'empreinte de mot de passe dans le journal, lisible par tout compte connecté en V2 et V3.
    const sansSecret = <T>(objet: T): T => {
      if (cle !== 'users' || !objet || typeof objet !== 'object') return objet;
      const reste: Record<string, unknown> = { ...(objet as Record<string, unknown>) };
      for (const champ of ['hash', 'sel', 'iterations', 'versionAuthentification']) delete reste[champ];
      return reste as T;
    };
    return changements.map((c) => ({
      ts,
      user: this.identite.user,
      collection: cle,
      id: c.id,
      action: meta.action ?? c.action,
      avant: sansSecret(c.avant),
      apres: sansSecret(c.apres),
      ...(meta.motif ? { motif: meta.motif } : {}),
    }));
  }

  // ───────────── Restauration, verrous ─────────────

  private estValide(cle: CleFichier): (texte: string) => boolean {
    return (texte) => {
      try {
        analyserFichier(cle, texte, this.fichier(cle));
        return true;
      } catch {
        return false;
      }
    };
  }

  /** Copies avant écriture d'un fichier, de la plus récente à la plus ancienne. */
  copies(cle: CleFichier): Promise<CopieFichier[]> {
    return listerCopies(this.adapter, this.dossier(cle), cle);
  }

  /** Dernière copie valide d'un fichier (proposée quand le fichier est illisible). */
  async derniereCopieValide(cle: CleFichier): Promise<CopieFichier | null> {
    return (await derniereCopieValide(this.adapter, this.dossier(cle), cle, this.estValide(cle)))?.copie ?? null;
  }

  /**
   * Remet en place la dernière copie valide. Le fichier courant (même illisible) est d'abord conservé
   * comme copie : rien n'est perdu. La version repart au-dessus de toutes les versions connues.
   */
  restaurerDerniereCopie(cle: CleFichier): Promise<CopieFichier> {
    return this.enFile(cle, () =>
      this.sousVerrou(cle, async () => {
        const fichier = this.fichier(cle);
        const trouve = await derniereCopieValide(this.adapter, this.dossier(cle), cle, this.estValide(cle));
        if (!trouve) throw new AucuneCopieError(fichier);
        const restaure = analyserFichier(cle, trouve.texte, fichier);
        await this.remplacer(cle, restaure, { copie: trouve.copie.nom }, `Restauration de la copie ${trouve.copie.nom}`);
        return trouve.copie;
      }),
    );
  }

  /**
   * Remplace tout le contenu d'un fichier par `donnees` (restauration d'un instantané), même si le fichier
   * courant est illisible : il est d'abord conservé comme copie, la version repart au-dessus de toutes les
   * versions connues et chaque objet modifié est journalisé (action `restore`).
   */
  restaurerDonnees<C extends CleFichier>(
    cle: C,
    donnees: DonneesDe<C>,
    source: Record<string, string>,
    motif: string,
  ): Promise<DonneesDe<C>> {
    return this.enFile(cle, () =>
      this.sousVerrou(cle, async () => {
        const fichier = this.fichier(cle);
        const r = valider(schemaDe(cle), donnees, fichier);
        if (!r.ok) throw new DonneesInvalidesError(fichier, r.erreurs);
        return (await this.remplacer(cle, r.donnees as DonneesDe<C>, source, motif)) as DonneesDe<C>;
      }),
    );
  }

  /** Écriture d'une restauration (appelée sous verrou). */
  private async remplacer(
    cle: CleFichier,
    restaure: DonneesDe<CleFichier>,
    source: Record<string, string>,
    motif: string,
  ): Promise<DonneesDe<CleFichier>> {
    const fichier = this.fichier(cle);
    const actuel = await this.adapter.readText(this.chemin(cle));
    const maintenant = this.horloge();
    const ts = new Date(maintenant).toISOString();
    let versionActuelle = 0;
    let avant: object | null = this.cache.get(cle)?.donnees ?? null;
    if (actuel) {
      const m = /"version"\s*:\s*(\d+)/.exec(actuel.text);
      versionActuelle = m?.[1] ? Number(m[1]) : 0;
      try {
        avant = analyserFichier(cle, actuel.text, fichier);
      } catch {
        // Fichier courant illisible : la comparaison se fait avec la dernière version en cache.
      }
      await copierAvantEcriture(this.adapter, this.dossier(cle), cle, actuel.text, maintenant, this.copiesMax);
    }
    const precedent = this.cache.get(cle);
    const version = Math.max(versionActuelle, restaure.version, precedent?.version ?? 0) + 1;
    const ecrit = { ...restaure, version, updatedAt: ts, updatedBy: this.identite.user } as DonneesDe<CleFichier>;
    await this.adapter.writeText(this.chemin(cle), serialiserJson(ecrit));
    const lignes: LigneJournal[] = [
      { ts, user: this.identite.user, collection: cle, id: fichier, action: 'restore', avant: null, apres: source, motif },
    ];
    if (avant) {
      lignes.push(...this.lignesJournal(cle, changementsFichier(cle, avant, ecrit), ts, { action: 'restore', motif }));
    }
    await this.journal(cle).ajouter(lignes);
    this.invalides.delete(cle);
    this.mettreEnCache(cle, ecrit, null);
    this.emettre({ type: 'restaure', cle, version, source: motif });
    this.emettre({ type: 'charge', cle, version });
    return ecrit;
  }

  /** Verrou actuel d'un fichier, `null` s'il est libre. */
  lireVerrou(cle: CleFichier): Promise<EtatVerrou | null> {
    return this.verrous.lire(this.cibleVerrou(cle));
  }

  /** Déverrouillage forcé, tracé au journal (action `unlock`). */
  async forceUnlock(cle: CleFichier, motif?: string): Promise<ContenuVerrou | null> {
    const verrou = await this.verrous.forceUnlock(this.cibleVerrou(cle), this.journal(cle), motif);
    this.emettre({ type: 'deverrouille', cle, verrou });
    return verrou;
  }

  // ───────────── Synchronisation ─────────────

  /**
   * Relit le `lastModified` des fichiers suivis (en cache ou invalides) ; un fichier modifié est relu et,
   * si sa version a changé, rechargé dans le cache (événement `externe`). Un fichier corrompu est signalé
   * (`invalide`), un fichier réparé à la main est rechargé (`charge`).
   */
  async verifierChangements(): Promise<ChangementExterne[]> {
    const suivis = new Set<CleFichier>([...this.cache.keys(), ...this.invalides.keys()]);
    const parDossier = new Map<string, CleFichier[]>();
    for (const cle of suivis) {
      const dossier = this.dossier(cle);
      parDossier.set(dossier, [...(parDossier.get(dossier) ?? []), cle]);
    }
    const resultat: ChangementExterne[] = [];
    for (const [dossier, cles] of parDossier) {
      const entrees = new Map((await this.adapter.list(dossier)).map((e) => [e.name, e]));
      for (const cle of cles) {
        const entree = entrees.get(this.fichier(cle));
        if (!entree || entree.kind !== 'file') continue;
        const avant = this.cache.get(cle);
        const invalide = this.invalides.get(cle);
        if (invalide && invalide.lastModified === entree.lastModified) continue;
        if (avant && !invalide && avant.lastModified !== null && entree.lastModified === avant.lastModified) continue;
        const changement = await this.enFile(cle, async (): Promise<ChangementExterne | null> => {
          let disque: Awaited<ReturnType<Depot['lireDisque']>>;
          try {
            disque = await this.lireDisque(cle);
          } catch {
            return null;
          }
          const courant = this.cache.get(cle);
          this.mettreEnCache(cle, disque.donnees, disque.lastModified);
          if (!courant) {
            this.emettre({ type: 'charge', cle, version: disque.donnees.version });
            return null;
          }
          if (courant.version === disque.donnees.version) return null;
          const c: ChangementExterne = {
            cle,
            ancienneVersion: courant.version,
            version: disque.donnees.version,
            ancienUpdatedAt: courant.updatedAt,
            updatedAt: disque.donnees.updatedAt,
            updatedBy: disque.donnees.updatedBy,
          };
          this.emettre({ type: 'externe', ...c });
          return c;
        });
        if (changement) resultat.push(changement);
      }
    }
    return resultat;
  }
}
