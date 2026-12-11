import type { SaisieProjet } from '@core/domain/projets';
import type { StorageAdapter } from '@core/storage/adapter';
import { ErreurStockage, PermissionRefuseeError } from '@core/storage/errors';
import { demanderPermission, etatPermission, FsaAdapter, type FenetreAvecSelecteur, type RepertoireFsa } from '@core/storage/fsaAdapter';
import type { HandleStore } from '@core/storage/handleStore';
import type { SessionDistante } from '@core/storage/sessionDistante';
import { HttpAdapter, JetonServeur, SessionServeur } from '@core/storage/httpAdapter';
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

/** Variante V2 : les données sont sur le serveur de l'application. */
export const SOURCE_DISTANTE: string | null = 'Serveur de l’application';
const NOM_SERVEUR = SOURCE_DISTANTE;

/**
 * Premier écran (variante V2) : les données sont sur le serveur qui sert l'application ; s'il est vide,
 * l'assistant crée le premier projet. Pas de choix de dossier.
 */
export const demarrer: (deps?: Partial<DependancesDemarrage>) => Promise<EtatDemarrage> = async () => {
  const jeton = new JetonServeur();
  const adapter = new HttpAdapter(jeton);
  const session = new SessionServeur(jeton);
  try {
    // Aucun compte encore : ce poste installe l'application (jeton provisoire, voir server/app.ts).
    if ((await session.etat()).installation && !session.ouverte()) await session.ouvrirInstallation();
    const etat = await etatDossier(adapter);
    return etat === 'vide'
      ? { etape: 'initialiser', adapter, nom: NOM_SERVEUR, session }
      : { etape: 'pret', adapter, nom: NOM_SERVEUR, session };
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
 * Variante V2 : pas de dossier à choisir ; « Réessayer » relance la connexion au serveur.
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
  const jeton = adapter instanceof HttpAdapter ? adapter.jeton : new JetonServeur();
  return { etape: 'pret', adapter, nom, session: new SessionServeur(jeton) };
}
