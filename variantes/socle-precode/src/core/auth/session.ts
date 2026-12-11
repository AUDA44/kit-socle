/**
 * Session et comptes (SECURITY_BACKUP §Comptes) : lecture de `_admin/users.json` et `projets.json`,
 * authentification au message neutre, jeton de session (`sessionStorage`, ou IndexedDB 72 h si « Rester connecté »),
 * création du premier administrateur et changement de mot de passe, écrits par le dépôt (verrou, copie, journal).
 */
import type { Projet, Utilisateur } from '@core/domain/types';
import { idAleatoire } from '@core/domain/ids';
import type { StorageAdapter } from '@core/storage/adapter';
import type { MagasinCleValeur } from '@core/storage/handleStore';
import { creerIdentite } from '@core/storage/identite';
import { analyserFichier, cheminFichier, Depot } from '@core/storage/repository';
import { EMPREINTE_LEURRE, genererMotDePasseTemporaire, hacherMotDePasse, verifierMotDePasse } from './crypto';
import {
  LOGIN_ADMIN_SECOURS,
  MESSAGE_ECHEC_CONNEXION,
  normaliserLogin,
  TOUS_PROJETS,
  type SaisiePremierAdministrateur,
} from './domain/comptes';

// ───────────── Lecture des comptes ─────────────

export type FichierComptes = 'users' | 'projets';

export type LectureComptes =
  { ok: true; utilisateurs: Utilisateur[]; projets: Projet[] } | { ok: false; cle: FichierComptes; fichier: string; erreur: Error };

async function lireUtilisateurs(adapter: StorageAdapter): Promise<Utilisateur[]> {
  const lu = await adapter.readText(cheminFichier('users', ''));
  return lu ? analyserFichier('users', lu.text, '_admin/users.json').records : [];
}

async function lireProjets(adapter: StorageAdapter): Promise<Projet[]> {
  const lu = await adapter.readText(cheminFichier('projets', ''));
  return lu ? analyserFichier('projets', lu.text, 'projets.json').records : [];
}

/** Comptes et projets du dossier ; un fichier absent est vide, un fichier illisible est signalé (jamais écrasé). */
export async function lireComptes(adapter: StorageAdapter): Promise<LectureComptes> {
  let utilisateurs: Utilisateur[];
  try {
    utilisateurs = await lireUtilisateurs(adapter);
  } catch (e) {
    return { ok: false, cle: 'users', fichier: '_admin/users.json', erreur: e instanceof Error ? e : new Error(String(e)) };
  }
  try {
    const projets = await lireProjets(adapter);
    return { ok: true, utilisateurs, projets };
  } catch (e) {
    return { ok: false, cle: 'projets', fichier: 'projets.json', erreur: e instanceof Error ? e : new Error(String(e)) };
  }
}

export function trouverCompte(utilisateurs: readonly Utilisateur[], login: string): Utilisateur | undefined {
  const cle = normaliserLogin(login);
  return utilisateurs.find((u) => u.login === cle);
}

// ───────────── Authentification ─────────────

export type ResultatAuthentification = { ok: true; utilisateur: Utilisateur } | { ok: false; message: string };

/**
 * Vérifie identifiant et mot de passe. Identifiant inconnu, compte inactif ou mauvais mot de passe donnent
 * le même message, après le même calcul PBKDF2 (pas d'indice sur l'existence d'un compte).
 */
export async function authentifier(
  utilisateurs: readonly Utilisateur[],
  login: string,
  motDePasse: string,
): Promise<ResultatAuthentification> {
  const compte = trouverCompte(utilisateurs, login);
  const correct = await verifierMotDePasse(motDePasse, compte ?? EMPREINTE_LEURRE);
  if (!compte || !compte.actif || !correct) return { ok: false, message: MESSAGE_ECHEC_CONNEXION };
  return { ok: true, utilisateur: compte };
}

// ───────────── Jeton de session ─────────────

export const CLE_JETON = 'socle.session';
export const DUREE_RESTER_CONNECTE_MS = 72 * 60 * 60 * 1000;

export function cleJeton(dossier: string): string {
  return `${CLE_JETON}:${encodeURIComponent(dossier)}`;
}

export interface JetonSession {
  login: string;
  /** Identité locale de la racine, distincte du nom du dossier. */
  dossier: string;
  /** Fin de validité (ms) pour « Rester connecté » ; `null` : le temps de l'onglet. */
  expire: number | null;
  /** Invalide les jetons émis avant un changement de mot de passe ou de statut. */
  versionAuthentification: string;
}

type StockageOnglet = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface StockageJetons {
  /** `sessionStorage` (jeton de l'onglet). */
  onglet: StockageOnglet | null;
  /** IndexedDB du poste (jeton « Rester connecté 72 h »). */
  poste: MagasinCleValeur;
}

function estJeton(v: unknown): v is JetonSession {
  if (!v || typeof v !== 'object') return false;
  const j = v as Record<string, unknown>;
  return (
    typeof j.login === 'string' &&
    typeof j.dossier === 'string' &&
    (j.expire === null || (typeof j.expire === 'number' && Number.isFinite(j.expire))) &&
    typeof j.versionAuthentification === 'string'
  );
}

function lireOnglet(onglet: StockageOnglet | null, cle: string): JetonSession | null {
  try {
    const brut = onglet?.getItem(cle);
    if (!brut) return null;
    const v: unknown = JSON.parse(brut);
    return estJeton(v) ? v : null;
  } catch {
    return null;
  }
}

/** Jeton à conserver après une connexion. */
export function nouveauJeton(
  login: string,
  dossier: string,
  resterConnecte: boolean,
  maintenant: number,
  versionAuthentification = 'legacy',
): JetonSession {
  return {
    login,
    dossier,
    expire: resterConnecte ? maintenant + DUREE_RESTER_CONNECTE_MS : null,
    versionAuthentification,
  };
}

export interface ResultatEnregistrementJeton {
  onglet: boolean;
  poste: boolean;
}

/** Mémorise le jeton par dossier et signale la disponibilité réelle des deux stockages. */
export async function enregistrerJeton(stockage: StockageJetons, jeton: JetonSession): Promise<ResultatEnregistrementJeton> {
  const cle = cleJeton(jeton.dossier);
  let onglet = false;
  try {
    stockage.onglet?.setItem(cle, JSON.stringify(jeton));
    onglet = true;
  } catch {
    onglet = false;
  }
  let poste = false;
  try {
    if (jeton.expire !== null) await stockage.poste.ecrire(cle, jeton);
    else await stockage.poste.supprimer(cle);
    poste = true;
  } catch {
    poste = false;
  }
  return { onglet, poste };
}

/** Jeton valide pour ce dossier (onglet d'abord, puis poste) ; un jeton expiré est effacé. */
export async function lireJeton(stockage: StockageJetons, dossier: string, maintenant: number): Promise<JetonSession | null> {
  const valide = (j: JetonSession | null): j is JetonSession =>
    j !== null && j.dossier === dossier && (j.expire === null || j.expire > maintenant);
  const cle = cleJeton(dossier);
  const onglet = lireOnglet(stockage.onglet, cle);
  if (valide(onglet)) return onglet;
  let poste: JetonSession | null = null;
  try {
    const v = await stockage.poste.lire(cle);
    poste = estJeton(v) ? v : null;
  } catch {
    poste = null;
  }
  if (valide(poste) && poste.expire !== null) return poste;
  if (onglet || poste) await effacerJeton(stockage, dossier);
  return null;
}

export async function effacerJeton(stockage: StockageJetons, dossier?: string): Promise<{ onglet: boolean; poste: boolean }> {
  const cle = dossier === undefined ? CLE_JETON : cleJeton(dossier);
  let onglet = true;
  try {
    stockage.onglet?.removeItem(cle);
  } catch {
    onglet = false;
  }
  let poste = true;
  try {
    await stockage.poste.supprimer(cle);
    if (dossier === undefined) poste = false;
  } catch {
    poste = false;
  }
  return { onglet, poste };
}

/**
 * Compte d'une session restaurée : relu dans `users.json` à chaque démarrage ; un compte supprimé ou
 * désactivé est déconnecté.
 */
export function compteDuJeton(utilisateurs: readonly Utilisateur[], jeton: JetonSession | null): Utilisateur | null {
  if (!jeton) return null;
  const compte = trouverCompte(utilisateurs, jeton.login);
  return compte?.actif && (compte.versionAuthentification ?? 'legacy') === (jeton.versionAuthentification ?? 'legacy') ? compte : null;
}

// ───────────── Écritures ─────────────

export interface OptionsEcritureComptes {
  /** Itérations PBKDF2 (tests uniquement ; 600 000 par défaut). */
  iterations?: number;
  /** Horloge (ms) du dépôt. */
  horloge?: () => number;
}

function depotComptes(adapter: StorageAdapter, auteur: Pick<Utilisateur, 'login' | 'nom'>, horloge?: () => number): Depot {
  return new Depot({
    adapter,
    dossierProjet: '',
    identite: creerIdentite(auteur.login, auteur.nom),
    ...(horloge ? { horloge } : {}),
  });
}

export class ComptesDejaCreesError extends Error {
  constructor() {
    super('Un compte existe déjà dans _admin/users.json : connectez-vous avec celui-ci.');
    this.name = 'ComptesDejaCreesError';
  }
}

export class CompteIntrouvableError extends Error {
  constructor(login: string) {
    super(`Le compte « ${login} » n’existe plus dans _admin/users.json.`);
    this.name = 'CompteIntrouvableError';
  }
}

export interface ResultatCreationPremierAdministrateur {
  administrateur: Utilisateur;
  compteSecours: { login: string; motDePasseTemporaire: string; utilisateur: Utilisateur };
}

/**
 * Premier lancement : crée l'administrateur choisi et un compte de secours à secret temporaire aléatoire
 * dans un `users.json` vide.
 * Si un autre poste a créé un compte entre-temps, rien n'est écrit (`ComptesDejaCreesError`).
 */
export async function creerPremierAdministrateur(
  adapter: StorageAdapter,
  saisie: Pick<SaisiePremierAdministrateur, 'nom' | 'login' | 'motDePasse'>,
  options: OptionsEcritureComptes = {},
): Promise<ResultatCreationPremierAdministrateur> {
  const login = normaliserLogin(saisie.login);
  if (login === LOGIN_ADMIN_SECOURS) {
    throw new Error('Cet identifiant est réservé au compte administrateur de secours.');
  }
  const nom = saisie.nom.trim();
  const empreinte = await hacherMotDePasse(saisie.motDePasse, options.iterations ? { iterations: options.iterations } : {});
  const motDePasseTemporaire = genererMotDePasseTemporaire();
  const empreinteSecours = await hacherMotDePasse(motDePasseTemporaire, options.iterations ? { iterations: options.iterations } : {});
  const depot = depotComptes(adapter, { login, nom }, options.horloge);
  const admin: Utilisateur = {
    login,
    personneId: null,
    nom,
    actif: true,
    ...empreinte,
    doitChangerMotDePasse: false,
    roles: { [TOUS_PROJETS]: 'admin' },
    derniereConnexion: new Date(depot.maintenant()).toISOString(),
    versionAuthentification: idAleatoire('auth'),
  };
  const utilisateurSecours: Utilisateur = {
    login: LOGIN_ADMIN_SECOURS,
    personneId: null,
    nom: 'Administrateur de secours',
    actif: true,
    ...empreinteSecours,
    doitChangerMotDePasse: true,
    roles: { [TOUS_PROJETS]: 'admin' },
    derniereConnexion: null,
    versionAuthentification: idAleatoire('auth'),
  };
  await depot.mutate('users', (d) => {
    if (d.records.length > 0) throw new ComptesDejaCreesError();
    return { ...d, records: [admin, utilisateurSecours] };
  });
  return {
    administrateur: admin,
    compteSecours: {
      login: LOGIN_ADMIN_SECOURS,
      motDePasseTemporaire,
      utilisateur: utilisateurSecours,
    },
  };
}

/** Nouveau mot de passe : nouvelle empreinte (sel neuf), fin du mot de passe temporaire. */
export async function changerMotDePasse(
  adapter: StorageAdapter,
  utilisateur: Pick<Utilisateur, 'login' | 'nom'>,
  nouveau: string,
  options: OptionsEcritureComptes = {},
): Promise<Utilisateur> {
  const empreinte = await hacherMotDePasse(nouveau, options.iterations ? { iterations: options.iterations } : {});
  const versionAuthentification = idAleatoire('auth');
  const depot = depotComptes(adapter, utilisateur, options.horloge);
  const r = await depot.mutate('users', (d) => {
    if (!d.records.some((u) => u.login === utilisateur.login)) throw new CompteIntrouvableError(utilisateur.login);
    return {
      ...d,
      records: d.records.map((u) =>
        u.login === utilisateur.login
          ? {
              ...u,
              ...empreinte,
              versionAuthentification,
              doitChangerMotDePasse: false,
            }
          : u,
      ),
    };
  });
  const maj = r.donnees.records.find((u) => u.login === utilisateur.login);
  if (!maj) throw new CompteIntrouvableError(utilisateur.login);
  return maj;
}

/** Date de dernière connexion (affichée dans l'administration). */
export async function noterConnexion(
  adapter: StorageAdapter,
  utilisateur: Pick<Utilisateur, 'login' | 'nom'>,
  options: Pick<OptionsEcritureComptes, 'horloge'> = {},
): Promise<void> {
  const depot = depotComptes(adapter, utilisateur, options.horloge);
  const quand = new Date(depot.maintenant()).toISOString();
  await depot.mutate('users', (d) => ({
    ...d,
    records: d.records.map((u) => (u.login === utilisateur.login ? { ...u, derniereConnexion: quand } : u)),
  }));
}
