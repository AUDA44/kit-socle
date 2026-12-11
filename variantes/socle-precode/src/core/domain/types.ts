/**
 * Types communs du socle (docs/DATA_MODEL.md, docs/socle/ARCHITECTURE.md).
 * Les types d'une collection sont dans le module qui la possède (`modules/<x>/domain/types.ts`)
 * ou dans le noyau partagé (`core/annuaire`, `core/projet`, `core/vues`).
 * Dates : 'YYYY-MM-DD' ; horodatages : ISO UTC ; champ absent = null.
 * Les champs calculés (phase, âge, retard, taux…) ne sont jamais stockés.
 */
import type { ROLES_APPLICATION } from '@/parametres';

// ───────────────────────── Enveloppe commune ─────────────────────────

/** En-tête commun à tous les fichiers JSON de données. */
export interface EnteteFichier {
  collection: string;
  /** Version du format, pour les migrations (`src/core/storage/migrations.ts`). */
  schema: number;
  /** Incrémentée à chaque écriture (contrôle de concurrence). */
  version: number;
  updatedAt: string;
  updatedBy: string;
}

/** Fichier de collection : en-tête + liste d'objets. */
export interface FichierCollection<T> extends EnteteFichier {
  records: T[];
}

// ───────────────────────── Énumérations du socle ─────────────────────────

/** Code d'un rôle de l'application, fixé au cadrage dans `src/parametres.ts` (ROLES_APPLICATION). */
export type Role = (typeof ROLES_APPLICATION)[number]['code'];
export type ActionJournal = 'create' | 'update' | 'delete' | 'restore' | 'import' | 'unlock';
export type MotifInstantane = 'quotidien' | 'avant-import' | 'avant-cloture' | 'avant-restauration' | 'avant-purge' | 'manuel';

// ───────────────────────── Racine ─────────────────────────

export interface OptionsProjet {
  pentecoteChomee: boolean;
  alsaceMoselle: boolean;
  /** Chemin relatif d'un second dossier de copie des instantanés (D17) ; null = désactivé. */
  copieSecondaire: string | null;
  titre?: string;
  /** Data-URL réduite (≤ 320 px de haut). */
  logo?: string;
}

/** Entrée de `projets.json`. */
export interface Projet {
  code: string;
  nom: string;
  dossier: string;
  actif: boolean;
  options: OptionsProjet;
}

/** Entrée de `_admin/users.json`. */
export interface ProfilUtilisateur {
  personneId: string | null;
  email: string | null;
}

export interface Utilisateur {
  login: string;
  /** Lien historique, conservé pour les fichiers de comptes antérieurs aux profils par projet. */
  personneId: string | null;
  nom: string;
  /** Profil propre à chaque projet ; facultatif pour lire les comptes existants. */
  profilsProjet?: Record<string, ProfilUtilisateur>;
  actif: boolean;
  /** PBKDF2-SHA256, base64. */
  hash: string;
  sel: string;
  iterations: number;
  /** Identifiant de révocation, renouvelé au changement du mot de passe ou du statut actif. */
  versionAuthentification?: string;
  doitChangerMotDePasse: boolean;
  /** Code projet → rôle ; '*' = tous les projets. */
  roles: Record<string, Role>;
  derniereConnexion: string | null;
  /** Thème d'affichage choisi par l'utilisateur (`null` ou absent = thème par défaut de l'application). */
  themeStyle?: string | null;
  /** Préférences personnelles partagées entre postes ; absentes = décors et animations autorisés. */
  effetsTheme?: { decors: boolean; animations: boolean; saisonAuto?: boolean; economiser?: boolean };
  /** Saison Noël explicitement remplacée par un choix manuel, jusqu'à la fin de la saison. */
  themeManuelSaison?: string | null;
}

// ───────────────────────── Fichiers techniques ─────────────────────────

/** Valeur JSON quelconque (objet, liste, scalaire ou null). */
export type ValeurJson = null | string | number | boolean | unknown[] | { [cle: string]: unknown };

/** `_locks/<collection>.lock`. */
export interface Verrou {
  user: string;
  poste: string;
  session: string;
  since: string;
  expiresAt: string;
}

/** Une ligne de `_journal/AAAA-MM.ndjson`. */
export interface LigneJournal {
  ts: string;
  user: string;
  collection: string;
  id: string;
  action: ActionJournal;
  /** État avant (null pour une création). */
  avant: ValeurJson;
  /** État après (null pour une suppression). */
  apres: ValeurJson;
  motif?: string | null;
}

export interface FichierManifeste {
  nom: string;
  octets: number;
  sha256: string;
  /** Nombre d'objets (1 pour `projet.json`). */
  records: number;
}

/** `_backups/instantanes/<nom>.manifest.json`. */
export interface ManifesteInstantane {
  date: string;
  motif: MotifInstantane;
  user: string;
  fichiers: FichierManifeste[];
}

// ───────────────────────── Collections ─────────────────────────

/**
 * Correspondance collection → type d'objet. Interface ouverte : chaque module (ou noyau partagé)
 * y ajoute ses collections par augmentation (`declare module '@core/domain/types'`) dans son `data/schema.ts`.
 */
export interface RecordsParCollection {
  projets: Projet;
  users: Utilisateur;
}

/** Nom de collection (valeur du champ `collection`) des fichiers à `records`. */
export type NomCollection = keyof RecordsParCollection & string;

export type FichierProjets = FichierCollection<Projet>;
export type FichierUtilisateurs = FichierCollection<Utilisateur>;
