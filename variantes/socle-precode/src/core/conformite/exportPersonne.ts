/**
 * Droit d'accès (RGPD, article 15) : toutes les données d'une personne, à partir de son identifiant de compte,
 * en un fichier JSON lisible. Lecture seule ; réservé à un administrateur de tous les projets
 * (Administration › Données personnelles).
 * Contenu : son compte (sans les empreintes de mot de passe), sa fiche d'annuaire dans chaque projet et les objets
 * que chaque module déclare la concerner (`donneesPersonne`), les lignes du journal qui la concernent (journal du socle et, en V3, de la base). Les lignes qu'elle a
 * écrites sur d'autres objets ne gardent que la date, l'objet et l'action : l'état avant / après peut contenir
 * les données d'autres personnes (article 15-4).
 */
import type { Personne } from '@core/annuaire/domain/types';
import { personneDeUtilisateur } from '@core/domain/profilsUtilisateur';
import type { LigneJournal, Utilisateur } from '@core/domain/types';
import { joindreChemin, type StorageAdapter } from '@core/storage/adapter';
import { FICHIER_UTILISATEURS } from '@core/storage/initialisation';
import { Journal } from '@core/storage/journal';
import { dossiersDuProjet } from './conservation';
import { dossierProjet } from '@core/domain/projets';
import { registreActif } from '@core/registry/registre';

/** Champs techniques jamais exportés (empreintes et paramètres du mot de passe). */
const CHAMPS_SECRETS = new Set(['hash', 'sel', 'iterations', 'versionAuthentification']);

/** Copie sans les champs secrets, à toute profondeur (le journal des comptes en contient). */
export function sansSecrets<T>(valeur: T): T {
  if (Array.isArray(valeur)) return valeur.map((v) => sansSecrets(v as unknown)) as T;
  if (typeof valeur === 'object' && valeur !== null) {
    return Object.fromEntries(
      Object.entries(valeur as Record<string, unknown>)
        .filter(([cle]) => !CHAMPS_SECRETS.has(cle))
        .map(([cle, v]) => [cle, sansSecrets(v)]),
    ) as T;
  }
  return valeur;
}

/** Ligne écrite par la personne sur l'objet de quelqu'un d'autre : sans l'état avant / après. */
export type LigneAction = Pick<LigneJournal, 'ts' | 'user' | 'collection' | 'id' | 'action'>;

export interface ProjetExport {
  code: string;
  personne: Personne | null;
  /** Lignes portant sur la personne (compte, fiche), complètes. */
  journal: LigneJournal[];
  /** Actions de la personne sur d'autres objets, sans leur contenu. */
  actions: LigneAction[];
  /** Objets des modules qui la concernent (point d'accroche `donneesPersonne` de chaque module). */
  modules: Record<string, unknown>;
}

export interface ExportPersonne {
  /** Horodatage ISO de l'export. */
  genereLe: string;
  login: string;
  compte: Omit<Utilisateur, 'hash' | 'sel' | 'iterations' | 'versionAuthentification'>;
  projets: ProjetExport[];
  /** Journal des comptes et de la liste des projets (dossiers `_admin` et racine), mêmes règles. */
  journalAdministration: LigneJournal[];
  actionsAdministration: LigneAction[];
  /** Journal tenu par la base (V3), absent sinon. */
  journalBase?: unknown[];
  /** Parties non lues faute de droits : l'export est alors incomplet. */
  nonLus: string[];
}

async function lireRecords<T>(adapter: StorageAdapter, chemin: string): Promise<T[]> {
  const fichier = await adapter.readText(chemin);
  if (!fichier) return [];
  const json = JSON.parse(fichier.text) as { records?: unknown };
  return Array.isArray(json.records) ? (json.records as T[]) : [];
}

/** Modules installés (aucun hors application : tests unitaires sans registre). */
function modulesActifs() {
  try {
    return registreActif().modules;
  } catch {
    return [];
  }
}

/** Lignes des journaux des dossiers donnés : sur la personne (complètes), ou écrites par elle (réduites). */
async function lignesConcernant(
  adapter: StorageAdapter,
  dossiers: readonly string[],
  login: string,
  ids: readonly string[],
): Promise<{ journal: LigneJournal[]; actions: LigneAction[] }> {
  const journal: LigneJournal[] = [];
  const actions: LigneAction[] = [];
  for (const dossier of dossiers) {
    // Lecture seule : aucun verrou nécessaire (le journal n'est jamais réécrit, seulement complété).
    const { lignes } = await new Journal(adapter, dossier, (fn) => fn()).lire();
    for (const l of lignes) {
      if (ids.includes(l.id)) journal.push(sansSecrets(l));
      else if (l.user === login) actions.push({ ts: l.ts, user: l.user, collection: l.collection, id: l.id, action: l.action });
    }
  }
  const parDate = <L extends { ts: string }>(a: L, b: L) => Date.parse(a.ts) - Date.parse(b.ts);
  return { journal: journal.sort(parDate), actions: actions.sort(parDate) };
}

async function exporterProjet(
  adapter: StorageAdapter,
  compte: Utilisateur,
  code: string,
): Promise<{ projet: ProjetExport | null; ids: string[] }> {
  const dossier = dossierProjet(code);
  const personneId = personneDeUtilisateur(compte, code);
  const personnes = await lireRecords<Personne>(adapter, joindreChemin(dossier, 'personnes.json'));
  const personne = personneId ? (personnes.find((p) => p.id === personneId) ?? null) : null;
  const ids = [compte.login, ...(personne ? [personne.id] : [])];
  const { journal, actions } = await lignesConcernant(adapter, dossiersDuProjet(code), compte.login, ids);
  const modules: Record<string, unknown> = {};
  for (const m of modulesActifs()) {
    if (!m.donneesPersonne) continue;
    const donnees = await m.donneesPersonne({
      codeProjet: code,
      login: compte.login,
      personneId: personne?.id ?? null,
      lire: <T>(fichier: string) => lireRecords<T>(adapter, joindreChemin(dossier, fichier)),
    });
    if (donnees !== undefined && donnees !== null && !(Array.isArray(donnees) && donnees.length === 0))
      modules[m.id] = sansSecrets(donnees);
  }
  const vide = !personne && journal.length === 0 && actions.length === 0 && Object.keys(modules).length === 0;
  return { projet: vide ? null : { code, personne, journal, actions, modules }, ids };
}

/** Données de la personne `login` dans les projets donnés (codes). */
export async function exporterDonneesPersonne(
  adapter: StorageAdapter,
  login: string,
  codesProjets: readonly string[],
  maintenant: number,
): Promise<ExportPersonne> {
  const utilisateurs = await lireRecords<Utilisateur>(adapter, FICHIER_UTILISATEURS);
  const compte = utilisateurs.find((u) => u.login === login);
  if (!compte) throw new Error(`Aucun compte « ${login} ».`);

  const projets: ProjetExport[] = [];
  const idsPersonne = new Set([login]);
  const nonLus: string[] = [];
  for (const code of codesProjets) {
    try {
      const { projet, ids } = await exporterProjet(adapter, compte, code);
      ids.forEach((id) => idsPersonne.add(id));
      if (projet) projets.push(projet);
    } catch {
      nonLus.push(`projet ${code}`);
    }
  }

  const administration = await lignesConcernant(adapter, ['_admin', ''], login, [login]);

  let journalBase: unknown[] | undefined;
  if (adapter.journalBase) {
    try {
      journalBase = sansSecrets(await adapter.journalBase.lignesDe(login, [...idsPersonne]));
    } catch {
      nonLus.push('journal de la base');
    }
  }

  return {
    genereLe: new Date(maintenant).toISOString(),
    login,
    compte: sansSecrets(compte),
    projets,
    journalAdministration: administration.journal,
    actionsAdministration: administration.actions,
    ...(journalBase ? { journalBase } : {}),
    nonLus,
  };
}

/** Nom du fichier téléchargé : `donnees-<login>-<AAAA-MM-JJ>.json`. */
export function nomFichierExport(login: string, maintenant: number): string {
  const sur = login.replace(/[^A-Za-z0-9._-]/g, '_');
  return `donnees-${sur}-${new Date(maintenant).toISOString().slice(0, 10)}.json`;
}
