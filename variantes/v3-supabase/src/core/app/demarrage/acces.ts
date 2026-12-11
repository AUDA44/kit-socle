import type { SaisieProjet } from '@core/domain/projets';
import type { StorageAdapter } from '@core/storage/adapter';
import { ErreurStockage, PermissionRefuseeError } from '@core/storage/errors';
import { demanderPermission, etatPermission, FsaAdapter, type FenetreAvecSelecteur, type RepertoireFsa } from '@core/storage/fsaAdapter';
import type { HandleStore } from '@core/storage/handleStore';
import type { SessionDistante } from '@core/storage/sessionDistante';
import { creerClientSupabase } from '@core/data/supabase/client';
import { SessionSupabase, SupabaseAdapter, type ClientSupabaseSocle } from '@core/storage/supabaseAdapter';
import { etatDossier, initialiserDossier } from '@core/storage/initialisation';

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

/** Variante V3 : les données sont dans Supabase (PostgreSQL, sécurité par ligne). */
export const SOURCE_DISTANTE: string | null = 'Supabase';
const NOM_SUPABASE = SOURCE_DISTANTE;

/** Client Supabase utilisé au démarrage (remplaçable dans les tests). */
export const fabriqueSupabase: { client: () => ClientSupabaseSocle } = { client: creerClientSupabase };

let sessionCourante: SessionSupabase | undefined;

/**
 * Premier écran (variante V3) : connexion à Supabase (session reprise si elle existe sur ce poste) ; base vide →
 * assistant de création du premier projet. Pas de choix de dossier.
 */
export const demarrer: (deps?: Partial<DependancesDemarrage>) => Promise<EtatDemarrage> = async () => {
  try {
    const client = fabriqueSupabase.client();
    const session = await new SessionSupabase(client, import.meta.env.VITE_DOMAINE_COMPTES).restaurer();
    sessionCourante = session;
    const adapter = new SupabaseAdapter(client);
    const etat = await etatDossier(adapter);
    return etat === 'vide'
      ? { etape: 'initialiser', adapter, nom: NOM_SUPABASE, session }
      : { etape: 'pret', adapter, nom: NOM_SUPABASE, session };
  } catch (e) {
    return { etape: 'choisir', erreur: messageErreur(e) };
  }
};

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
 * Variante V3 : pas de dossier à choisir ; « Réessayer » relance la connexion à Supabase.
 */
export const choisirDossier: (deps: DependancesDemarrage) => Promise<EtatDemarrage | null> = () => demarrer();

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
  return { etape: 'pret', adapter, nom, ...(sessionCourante ? { session: sessionCourante } : {}) };
}
