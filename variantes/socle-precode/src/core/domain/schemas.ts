/**
 * Schémas Zod communs du socle (enveloppe, projets, utilisateurs, fichiers techniques) et outils de validation.
 * Les schémas d'une collection sont dans le `data/schema.ts` du module (ou du noyau partagé) qui la possède.
 * Référence pour toute lecture de JSON : `safeParse` systématique, messages d'erreur en français.
 * Tous les objets sont en `passthrough` pour tolérer une édition manuelle (champs supplémentaires conservés).
 * Champs nullables absents → null ; listes absentes → [] (tolérance) ; les autres champs sont obligatoires.
 */
import { z } from 'zod';
import { ANCIENS_CODES_ROLES, ROLES_APPLICATION } from '@/parametres';
import type { EnteteFichier, LigneJournal, ManifesteInstantane, Projet, Role, Utilisateur, ValeurJson, Verrou } from './types';

/** Vérifie à la compilation que la sortie du schéma est conforme à l'interface de `types.ts`. */
export const conforme =
  <T>() =>
  <S extends z.ZodType<T, unknown>>(schema: S): S =>
    schema;

// ───────────────────────── Primitives ─────────────────────────

const RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date calendaire ISO `YYYY-MM-DD` réelle (pas de 31/02). */
export function estDateIso(valeur: string): boolean {
  const m = RE_DATE.exec(valeur);
  if (!m) return false;
  const a = Number(m[1]);
  const mo = Number(m[2]);
  const j = Number(m[3]);
  if (mo < 1 || mo > 12 || j < 1) return false;
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j;
}

const RE_HORODATAGE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

/** Horodatage ISO 8601 avec fuseau (`2026-10-19T21:10:00.000Z`). */
export function estHorodatage(valeur: string): boolean {
  return RE_HORODATAGE.test(valeur) && estDateIso(valeur.slice(0, 10)) && !Number.isNaN(Date.parse(valeur));
}

export const dateIsoSchema = z.string().refine(estDateIso, { message: 'date attendue au format AAAA-MM-JJ' });
export const horodatageSchema = z.string().refine(estHorodatage, { message: 'horodatage ISO attendu (ex. 2026-10-19T21:10:00.000Z)' });
/** Date ou horodatage (champs « le », « date » de commentaire…). */
export const dateOuHorodatageSchema = z.string().refine((v) => estDateIso(v) || estHorodatage(v), {
  message: 'date (AAAA-MM-JJ) ou horodatage ISO attendu',
});

export const texte = z.string().min(1);
export const texteNullable = z.string().nullable().prefault(null);
const emailNullable = texteNullable.refine((valeur) => valeur === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeur), {
  message: 'adresse e-mail invalide',
});
export const dateNullable = dateIsoSchema.nullable().prefault(null);
export const listeTextes = z.array(z.string()).prefault([]);
export const entierPositif = z.number().int().nonnegative();

// ───────────────────────── Énumérations ─────────────────────────

/** Anciens codes de rôle encore présents dans des comptes, relus vers un code actuel (`src/parametres.ts`). */
export const ANCIENS_ROLES: Readonly<Record<string, string>> = ANCIENS_CODES_ROLES;
const CODES_ROLES = ROLES_APPLICATION.map((r) => r.code) as [Role, ...Role[]];
export const roleSchema = z.preprocess((v) => (typeof v === 'string' ? (ANCIENS_ROLES[v] ?? v) : v), z.enum(CODES_ROLES));
export const actionJournalSchema = z.enum(['create', 'update', 'delete', 'restore', 'import', 'unlock']);
export const motifInstantaneSchema = z.enum(['quotidien', 'avant-import', 'avant-cloture', 'avant-restauration', 'avant-purge', 'manuel']);

// ───────────────────────── Enveloppe ─────────────────────────

/** Version courante du format des fichiers (champ `schema`). */
export const VERSION_SCHEMA = 1;

export const enteteSchema = conforme<EnteteFichier>()(
  z
    .object({
      collection: texte,
      schema: z.number().int().min(1),
      version: entierPositif,
      updatedAt: horodatageSchema,
      updatedBy: texte,
    })
    .passthrough(),
);

/** Enveloppe de collection générique : en-tête + `records` validés par `recordSchema`. */
export function collectionSchema<S extends z.ZodTypeAny>(recordSchema: S, nom?: string) {
  return enteteSchema
    .extend({
      collection: nom === undefined ? texte : texte.refine((v) => v === nom, { message: `« ${nom} » attendu` }),
      records: z.array(recordSchema),
    })
    .passthrough();
}

// ───────────────────────── Racine ─────────────────────────

export const projetSchema = conforme<Projet>()(
  z
    .object({
      code: texte,
      nom: texte,
      dossier: texte,
      actif: z.boolean(),
      options: z
        .object({
          pentecoteChomee: z.boolean(),
          alsaceMoselle: z.boolean(),
          copieSecondaire: texteNullable,
          titre: z.string().optional(),
          logo: z.string().optional(),
        })
        .passthrough(),
    })
    .passthrough(),
);

export const effetsThemeSchema = z.object({
  decors: z.boolean(),
  animations: z.boolean(),
  saisonAuto: z.boolean().optional(),
  economiser: z.boolean().optional(),
});

export const utilisateurSchema = conforme<Utilisateur>()(
  z
    .object({
      login: texte.refine((v) => v === v.toLowerCase() && v.trim() === v, {
        message: 'identifiant en minuscules, sans espace autour',
      }),
      personneId: texteNullable,
      nom: texte,
      profilsProjet: z
        .record(
          z.string(),
          z
            .object({
              personneId: texteNullable,
              email: emailNullable,
            })
            .passthrough(),
        )
        .optional(),
      actif: z.boolean(),
      hash: texte,
      sel: texte,
      iterations: z.number().int().positive(),
      versionAuthentification: texte.optional(),
      doitChangerMotDePasse: z.boolean(),
      roles: z.record(z.string(), roleSchema),
      derniereConnexion: horodatageSchema.nullable().prefault(null),
      themeStyle: z
        .string()
        .regex(/^[a-z][a-z0-9-]{0,31}$/)
        .nullable()
        .optional(),
      effetsTheme: effetsThemeSchema.optional(),
      themeManuelSaison: z
        .string()
        .regex(/^noel-\d{4}-\d{4}$/)
        .nullable()
        .optional(),
    })
    .passthrough(),
);

// ───────────────────────── Fichiers techniques ─────────────────────────

/** Valeur JSON présente (null accepté, absence refusée). */
export const valeurJsonSchema: z.ZodType<ValeurJson, unknown> = z.union([
  z.null(),
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.unknown()),
  z.record(z.string(), z.unknown()),
]);

export const verrouSchema = conforme<Verrou>()(
  z
    .object({
      user: texte,
      poste: texte,
      session: texte,
      since: horodatageSchema,
      expiresAt: horodatageSchema,
    })
    .passthrough(),
);

export const ligneJournalSchema = conforme<LigneJournal>()(
  z
    .object({
      ts: horodatageSchema,
      user: texte,
      collection: texte,
      id: texte,
      action: actionJournalSchema,
      avant: valeurJsonSchema,
      apres: valeurJsonSchema,
      motif: z.string().nullable().optional(),
    })
    .passthrough(),
);

export const manifesteInstantaneSchema = conforme<ManifesteInstantane>()(
  z
    .object({
      date: horodatageSchema,
      motif: motifInstantaneSchema,
      user: texte,
      fichiers: z.array(
        z
          .object({
            nom: texte,
            octets: entierPositif,
            sha256: z.string().regex(/^[0-9a-f]{64}$/, { message: 'empreinte SHA-256 hexadécimale attendue' }),
            records: entierPositif,
          })
          .passthrough(),
      ),
    })
    .passthrough(),
);

// ───────────────────────── Messages d'erreur en français ─────────────────────────

const TYPES_FR: Record<string, string> = {
  string: 'texte',
  number: 'nombre',
  integer: 'entier',
  boolean: 'booléen (true / false)',
  object: 'objet',
  array: 'liste',
  null: 'null',
  undefined: 'absent',
  date: 'date',
  nan: 'NaN',
};
const typeFr = (t: string) => TYPES_FR[t] ?? t;

/** Type JavaScript d'une valeur reçue, dans le vocabulaire de `TYPES_FR`. */
function typeRecu(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number' && Number.isNaN(v)) return 'nan';
  if (v instanceof Date) return 'date';
  return typeof v;
}

/** Carte d'erreurs Zod en français, destinée à un utilisateur métier. */
export const erreursFr: z.core.$ZodErrorMap = (issue) => {
  if (issue.input === undefined && issue.code !== 'custom') return { message: 'champ obligatoire manquant' };
  switch (issue.code) {
    case 'invalid_type':
      return { message: `${typeFr(issue.expected)} attendu, ${typeFr(typeRecu(issue.input))} trouvé` };
    case 'invalid_value':
      if (issue.values.length === 1) return { message: `valeur « ${String(issue.values[0])} » attendue` };
      return {
        message: `valeur « ${String(issue.input)} » non autorisée (valeurs possibles : ${issue.values.map(String).join(', ')})`,
      };
    case 'too_small':
      if (issue.origin === 'string') return { message: 'ne doit pas être vide' };
      if (issue.origin === 'array') return { message: `au moins ${String(issue.minimum)} élément(s) attendu(s)` };
      return {
        message: issue.inclusive
          ? `doit être supérieur ou égal à ${String(issue.minimum)}`
          : `doit être strictement supérieur à ${String(issue.minimum)}`,
      };
    case 'too_big':
      if (issue.origin === 'string') return { message: `${String(issue.maximum)} caractères au plus` };
      if (issue.origin === 'array') return { message: `${String(issue.maximum)} élément(s) au plus` };
      return {
        message: issue.inclusive
          ? `doit être inférieur ou égal à ${String(issue.maximum)}`
          : `doit être strictement inférieur à ${String(issue.maximum)}`,
      };
    case 'invalid_format':
      return { message: issue.message ?? 'format de texte invalide' };
    case 'invalid_union':
      return { message: 'valeur invalide' };
    case 'custom':
      return { message: issue.message ?? 'valeur invalide' };
    default:
      return undefined;
  }
};

/** Chemin d'une erreur Zod sans les clés symboles (jamais utilisées dans les fichiers JSON). */
export function cheminZod(chemin: readonly PropertyKey[]): (string | number)[] {
  return chemin.filter((p): p is string | number => typeof p !== 'symbol');
}

function libelleObjet(donnees: unknown, index: number): string {
  if (donnees && typeof donnees === 'object' && 'records' in donnees) {
    const records = (donnees as { records: unknown }).records;
    if (Array.isArray(records)) {
      const r: unknown = records[index];
      if (r && typeof r === 'object') {
        for (const cle of ['ref', 'code', 'id', 'login']) {
          const v = (r as Record<string, unknown>)[cle];
          if (typeof v === 'string' && v.length > 0) return `« ${v} »`;
        }
      }
    }
  }
  return `objet n° ${index + 1}`;
}

/** Chemin lisible d'une erreur : « ANO-031 » › parcours › 1 › motif. */
export function cheminLisible(chemin: (string | number)[], donnees: unknown): string {
  const morceaux: string[] = [];
  for (let i = 0; i < chemin.length; i++) {
    const p = chemin[i];
    if (i === 1 && chemin[0] === 'records' && typeof p === 'number') {
      morceaux[0] = libelleObjet(donnees, p);
      continue;
    }
    morceaux.push(typeof p === 'number' ? `n° ${p + 1}` : (p ?? ''));
  }
  return morceaux.join(' › ');
}

/** Messages lisibles (une ligne par problème) à partir d'une erreur Zod. */
export function formaterErreurs(erreur: z.ZodError, donnees: unknown, fichier?: string): string[] {
  return erreur.issues.map((issue) => {
    const chemin = cheminLisible(cheminZod(issue.path), donnees);
    const prefixe = [fichier, chemin].filter((s) => s !== undefined && s !== '').join(' — ');
    return prefixe ? `${prefixe} : ${issue.message}` : issue.message;
  });
}

export type ResultatValidation<T> = { ok: true; donnees: T } | { ok: false; erreurs: string[] };

/** `safeParse` avec messages en français. */
export function valider<T>(schema: z.ZodType<T, unknown>, donnees: unknown, fichier?: string): ResultatValidation<T> {
  const r = schema.safeParse(donnees, { error: erreursFr });
  if (r.success) return { ok: true, donnees: r.data };
  return { ok: false, erreurs: formaterErreurs(r.error, donnees, fichier) };
}
