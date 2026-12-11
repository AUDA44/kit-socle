import type { SaisieProjet } from '@core/domain/projets';
import type { StorageAdapter } from '@core/storage/adapter';
import { ErreurStockage, PermissionRefuseeError } from '@core/storage/errors';
import {
  demanderPermission,
  estAnnulation,
  etatPermission,
  FsaAdapter,
  selecteurDisponible,
  type FenetreAvecSelecteur,
  type RepertoireFsa,
} from '@core/storage/fsaAdapter';
import type { HandleStore } from '@core/storage/handleStore';
import type { SessionDistante } from '@core/storage/sessionDistante';
import { etatDossier, initialiserDossier } from '@core/storage/initialisation';

/**
 * Source distante des données (variantes V2 et V3) : nom affiché à la place du dossier partagé, `null` en V1.
 * Les écrans de démarrage adaptent leurs textes (pas de dossier à choisir, « Réessayer la connexion »).
 */
export const SOURCE_DISTANTE: string | null = null;

/** Étapes de l'accès au dossier partagé (SPEC §0). */
export type EtatDemarrage =
  | { etape: 'verification' }
  | { etape: 'incompatible' }
  | { etape: 'choisir'; erreur?: string }
  | { etape: 'autoriser'; racine: RepertoireFsa; nom: string; erreur?: string }
  | { etape: 'initialiser'; adapter: StorageAdapter; nom: string; session?: SessionDistante }
  | { etape: 'pret'; adapter: StorageAdapter; nom: string; session?: SessionDistante };

export interface DependancesDemarrage {
  fenetre: FenetreAvecSelecteur;
  magasin: HandleStore;
  /** Horodatage ISO courant (fichiers créés à l'initialisation). */
  maintenant: () => string;
}

const ACCES_REFUSE = 'L’accès au dossier a été refusé. Autorisez-le ou choisissez un autre dossier.';

export function messageErreur(e: unknown): string {
  if (e instanceof ErreurStockage) return e.message;
  if (e instanceof Error && e.message) return `Le dossier n’a pas pu être lu : ${e.message}`;
  return 'Le dossier n’a pas pu être lu.';
}

/** Premier écran : navigateur compatible ? dossier déjà mémorisé sur ce poste ? */
export async function demarrer(deps: DependancesDemarrage): Promise<EtatDemarrage> {
  if (!selecteurDisponible(deps.fenetre)) return { etape: 'incompatible' };
  const racine = await deps.magasin.lireRacine();
  if (!racine) return { etape: 'choisir' };
  return ouvrirRacine(racine);
}

/** Vérifie la permission sur un dossier puis détermine s'il faut l'initialiser. */
export async function ouvrirRacine(racine: RepertoireFsa): Promise<EtatDemarrage> {
  const permission = await etatPermission(racine);
  if (permission !== 'granted') {
    return {
      etape: 'autoriser',
      racine,
      nom: racine.name,
      ...(permission === 'denied' ? { erreur: ACCES_REFUSE } : {}),
    };
  }
  const adapter = new FsaAdapter(racine);
  try {
    const etat = await etatDossier(adapter);
    return etat === 'vide' ? { etape: 'initialiser', adapter, nom: racine.name } : { etape: 'pret', adapter, nom: racine.name };
  } catch (e) {
    if (e instanceof PermissionRefuseeError) return { etape: 'autoriser', racine, nom: racine.name, erreur: ACCES_REFUSE };
    return { etape: 'choisir', erreur: messageErreur(e) };
  }
}

/**
 * Ouvre le sélecteur de dossier (lecture-écriture), mémorise le choix sur ce poste puis l'ouvre.
 * Renvoie `null` si l'utilisateur a annulé.
 */
export async function choisirDossier(deps: DependancesDemarrage): Promise<EtatDemarrage | null> {
  const selecteur = deps.fenetre.showDirectoryPicker;
  if (typeof selecteur !== 'function') return { etape: 'incompatible' };
  let racine: RepertoireFsa;
  try {
    racine = await selecteur.call(deps.fenetre, { id: 'socle', mode: 'readwrite' });
  } catch (e) {
    if (estAnnulation(e)) return null;
    return { etape: 'choisir', erreur: messageErreur(e) };
  }
  await deps.magasin.memoriserRacine(racine);
  return ouvrirRacine(racine);
}

/** Clic sur « Autoriser » : redemande la permission (geste utilisateur requis par le navigateur). */
export async function autoriserAcces(racine: RepertoireFsa): Promise<EtatDemarrage> {
  const reponse = await demanderPermission(racine);
  if (reponse !== 'granted') return { etape: 'autoriser', racine, nom: racine.name, erreur: ACCES_REFUSE };
  return ouvrirRacine(racine);
}

/** Assistant : crée la structure du dossier vide puis ouvre l'application. */
export async function initialiser(
  adapter: StorageAdapter,
  nom: string,
  saisie: SaisieProjet,
  deps: Pick<DependancesDemarrage, 'maintenant'>,
): Promise<EtatDemarrage> {
  await initialiserDossier(adapter, saisie, deps.maintenant());
  return { etape: 'pret', adapter, nom };
}
