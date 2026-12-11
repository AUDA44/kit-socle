/**
 * Durée de conservation (RGPD, D6) : le journal des actions est gardé `journalMois` mois, puis supprimé
 * par un administrateur depuis Administration › Données personnelles. Les comptes désactivés qui ne se sont
 * pas connectés depuis `comptesInactifsMois` mois lui sont signalés pour suppression.
 * Les copies de sécurité et les instantanés ont leur propre rotation (nombre limité) : voir docs/conformite.
 */
import { FICHIERS_COLLECTIONS } from '@core/domain/collections';
import { dossierProjet } from '@core/domain/projets';
import type { Utilisateur } from '@core/domain/types';
import { joindreChemin, type StorageAdapter } from '@core/storage/adapter';
import { dossierJournal } from '@core/storage/journal';
import { dossierTechnique } from '@core/storage/repository';

/** Dossiers techniques (qui contiennent un `_journal/`) d'un projet : le sien et ceux des collections rangées en sous-dossier. */
export function dossiersDuProjet(code: string): string[] {
  const racine = dossierProjet(code);
  const dossiers = Object.values(FICHIERS_COLLECTIONS)
    .filter((f) => f.niveau === 'projet')
    .map((f) => dossierTechnique(joindreChemin(racine, f.chemin)));
  return [...new Set([racine, ...dossiers])];
}

/** Tous les dossiers de journal : racine, administration, collections de premier niveau et chaque projet. */
export function dossiersJournal(codesProjets: readonly string[]): string[] {
  const racines = Object.values(FICHIERS_COLLECTIONS)
    .filter((f) => f.niveau === 'racine')
    .map((f) => dossierTechnique(joindreChemin(f.chemin)));
  return [...new Set(['', '_admin', ...racines, ...codesProjets.flatMap(dossiersDuProjet)])];
}

const RE_MOIS = /^(\d{4}-\d{2})\.ndjson$/;

/** Premier mois conservé (`AAAA-MM`) : le mois courant moins `dureeMois`. */
export function premierMoisConserve(maintenant: number, dureeMois: number): string {
  const d = new Date(maintenant);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() - dureeMois;
  const annee = Math.floor(total / 12);
  const mois = total - annee * 12 + 1;
  return `${annee}-${String(mois).padStart(2, '0')}`;
}

/** Mois expirés (antérieurs au premier mois conservé), triés. */
export function moisExpires(mois: readonly string[], maintenant: number, dureeMois: number): string[] {
  const limite = premierMoisConserve(maintenant, dureeMois);
  return mois.filter((m) => m < limite).sort();
}

export interface PlanConservation {
  /** Premier mois conservé (`AAAA-MM`). */
  limite: string;
  /** Fichiers mensuels du journal à supprimer, par dossier. */
  fichiers: { dossier: string; mois: string[] }[];
  /** Vrai si la base tient aussi un journal (V3), purgé avec le même seuil. */
  journalBase: boolean;
}

/** Fichiers du journal du socle qui dépassent la durée de conservation, dans chaque dossier donné. */
export async function planConservation(
  adapter: StorageAdapter,
  dossiers: readonly string[],
  maintenant: number,
  dureeMois: number,
): Promise<PlanConservation> {
  const fichiers: PlanConservation['fichiers'] = [];
  for (const dossier of dossiers) {
    const mois = (await adapter.list(dossierJournal(dossier)))
      .filter((e) => e.kind === 'file')
      .map((e) => RE_MOIS.exec(e.name)?.[1])
      .filter((m): m is string => m !== undefined);
    const expires = moisExpires(mois, maintenant, dureeMois);
    if (expires.length) fichiers.push({ dossier, mois: expires });
  }
  return { limite: premierMoisConserve(maintenant, dureeMois), fichiers, journalBase: adapter.journalBase !== undefined };
}

export interface ResultatConservation {
  fichiersSupprimes: number;
  lignesBaseSupprimees: number;
}

/** Applique le plan : supprime les fichiers mensuels expirés, puis les lignes anciennes du journal de la base. */
export async function appliquerConservation(adapter: StorageAdapter, plan: PlanConservation): Promise<ResultatConservation> {
  let fichiersSupprimes = 0;
  for (const { dossier, mois } of plan.fichiers) {
    for (const m of mois) {
      await adapter.remove(joindreChemin(dossierJournal(dossier), `${m}.ndjson`));
      fichiersSupprimes++;
    }
  }
  const lignesBaseSupprimees = adapter.journalBase ? await adapter.journalBase.purgerAvant(`${plan.limite}-01T00:00:00.000Z`) : 0;
  return { fichiersSupprimes, lignesBaseSupprimees };
}

/** Comptes désactivés sans connexion depuis `dureeMois` mois (ou jamais connectés) : à proposer à la suppression. */
export function comptesInactifsAnciens(
  utilisateurs: readonly Pick<Utilisateur, 'login' | 'nom' | 'actif' | 'derniereConnexion'>[],
  maintenant: number,
  dureeMois: number,
): { login: string; nom: string; derniereConnexion: string | null }[] {
  const limite = `${premierMoisConserve(maintenant, dureeMois)}-01T00:00:00.000Z`;
  return utilisateurs
    .filter((u) => !u.actif && (u.derniereConnexion === null || u.derniereConnexion < limite))
    .map(({ login, nom, derniereConnexion }) => ({ login, nom, derniereConnexion }));
}
