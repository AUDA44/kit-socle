/**
 * État applicatif publié aux écrans : tranches `session`, `projet` (listes du projet), `donnees` (une entrée par
 * collection chargée) et `ui`. Le dépôt reste la source de vérité : `brancherDepot` recopie son cache à chaque
 * chargement, écriture locale, changement reçu d'un autre poste ou restauration.
 */
import { useStore } from 'zustand';
import type { FichierCollection, NomCollection, RecordsParCollection } from '@core/domain/types';
import { listesDuFichier } from '@core/projet/domain/projet';
import type { FichierProjet, ListesProjet } from '@core/projet/domain/types';
import { ErreurStockage } from '@core/storage/errors';
import { clesFichiers, type CleFichier, type Depot } from '@core/storage/repository';
import { storeRacine } from './store';

export interface EtatSession {
  /** Login de l'utilisateur connecté. */
  utilisateur: string | null;
  codeProjet: string | null;
  personneId: string | null;
}

export interface EtatProjet {
  fichier: FichierProjet | null;
  /** Listes de valeurs du projet (`projet.json`), vides tant qu'il n'est pas chargé. */
  listes: ListesProjet;
}

export type FichiersCharges = { readonly [K in NomCollection]?: FichierCollection<RecordsParCollection[K]> };

export interface EtatDonnees {
  /** Vrai une fois le chargement initial du dépôt recopié. */
  pret: boolean;
  fichiers: FichiersCharges;
}

export interface EtatUi {
  /** Date du jour `YYYY-MM-DD` (figée en démonstration, par `?today=` ou dans les tests ; sinon celle du poste). */
  aujourdhui: string;
  /**
   * Vrai : la date suit l'horloge du poste (dossier réel) : elle avance au changement de jour et `aujourdhuiCourant()` la relit
   * au moment de l'action. Faux ou absent : date figée (démonstration, tests).
   */
  dateDuPoste?: boolean;
}

export interface EtatApp {
  session: EtatSession;
  projet: EtatProjet;
  donnees: EtatDonnees;
  ui: EtatUi;
}

const initialSession = (): EtatSession => ({ utilisateur: null, codeProjet: null, personneId: null });
const initialProjet = (): EtatProjet => ({ fichier: null, listes: listesDuFichier(null) });
const initialDonnees = (): EtatDonnees => ({ pret: false, fichiers: {} });
const initialUi = (): EtatUi => ({ aujourdhui: new Date().toISOString().slice(0, 10) });

const tranches = {
  session: storeRacine.enregistrerSlice<EtatSession>('session', initialSession()),
  projet: storeRacine.enregistrerSlice<EtatProjet>('projet', initialProjet()),
  donnees: storeRacine.enregistrerSlice<EtatDonnees>('donnees', initialDonnees()),
  ui: storeRacine.enregistrerSlice<EtatUi>('ui', initialUi()),
};

let depotCourant: Depot | null = null;

/** État complet (lecture hors React). */
export function lireApp(): EtatApp {
  return {
    session: tranches.session.lire(),
    projet: tranches.projet.lire(),
    donnees: tranches.donnees.lire(),
    ui: tranches.ui.lire(),
  };
}

/**
 * Lecture réactive d'une partie de l'état. Le sélecteur doit renvoyer une valeur stable (référence du store
 * ou résultat d'un sélecteur mémoïsé `memoiser`) pour éviter des rendus inutiles.
 */
export function useApp<T>(selecteur: (etat: EtatApp) => T): T {
  return useStore(storeRacine.api, (racine) => selecteur(racine as unknown as EtatApp));
}

/** Mémoïse un calcul dérivé sur l'identité de ses entrées (les tranches ne changent de référence qu'à la modification). */
export function memoiser<E extends readonly unknown[], R>(entrees: (etat: EtatApp) => E, calcul: (...valeurs: E) => R) {
  let dernieres: E | null = null;
  let resultat: R;
  return (etat: EtatApp): R => {
    const valeurs = entrees(etat);
    if (dernieres === null || valeurs.length !== dernieres.length || valeurs.some((v, i) => !Object.is(v, dernieres?.[i]))) {
      dernieres = valeurs;
      resultat = calcul(...valeurs);
    }
    return resultat;
  };
}

const VIDE: readonly never[] = Object.freeze([]);

/** Objets d'une collection (tableau vide tant qu'elle n'est pas chargée). */
export function recordsDe<K extends NomCollection>(etat: Pick<EtatApp, 'donnees'>, nom: K): readonly RecordsParCollection[K][] {
  const fichier = etat.donnees.fichiers[nom] as FichierCollection<RecordsParCollection[K]> | undefined;
  return fichier?.records ?? VIDE;
}

export const selectionnerListes = (etat: EtatApp): ListesProjet => etat.projet.listes;
export const selectionnerPret = (etat: EtatApp): boolean => etat.donnees.pret;
export const selectionnerAujourdhui = (etat: EtatApp): string => etat.ui.aujourdhui;

/** Date locale du poste au format ISO `YYYY-MM-DD`. */
function isoDuPoste(maintenant: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`;
}

/**
 * Contexte de session et date du jour (appelé par l'application à la connexion / au changement de projet). Avec
 * `dateDuPoste` (dossier réel), la date donnée est ignorée : c'est celle du poste, relue à chaque appel d'`aujourdhuiCourant`.
 */
export function definirContexte(contexte: {
  utilisateur: string | null;
  codeProjet: string | null;
  personneId: string | null;
  aujourdhui: string;
  dateDuPoste?: boolean;
}): void {
  tranches.session.modifier((s) =>
    s.utilisateur === contexte.utilisateur && s.codeProjet === contexte.codeProjet && s.personneId === contexte.personneId
      ? s
      : { utilisateur: contexte.utilisateur, codeProjet: contexte.codeProjet, personneId: contexte.personneId },
  );
  const dateDuPoste = contexte.dateDuPoste === true;
  const aujourdhui = dateDuPoste ? isoDuPoste(new Date()) : contexte.aujourdhui;
  tranches.ui.modifier((u) =>
    u.aujourdhui === aujourdhui && (u.dateDuPoste === true) === dateDuPoste ? u : { ...u, aujourdhui, dateDuPoste },
  );
}

/**
 * Date du jour **au moment de l'appel** : date figée si elle l'est (démonstration, `?today=`, tests) ; sinon date
 * locale du poste, recopiée dans l'état si le jour a changé depuis (écrans, contrôles et relances suivent). À appeler au début de
 * toute action ou de tout contrôle daté (clôture d'une semaine, relance, purge), plutôt que de lire `ui.aujourdhui`.
 */
export function aujourdhuiCourant(maintenant: Date = new Date()): string {
  const u = tranches.ui.lire();
  if (u.dateDuPoste !== true) return u.aujourdhui;
  const jour = isoDuPoste(maintenant);
  if (jour !== u.aujourdhui) tranches.ui.modifier((x) => (x.aujourdhui === jour ? x : { ...x, aujourdhui: jour }));
  return jour;
}

/** Prévient à chaque changement de la date du jour de l'état ; renvoie le désabonnement. */
export function suivreAujourdhui(rappel: (jour: string) => void): () => void {
  return storeRacine.api.subscribe((etat, precedent) => {
    const jour = (etat as unknown as EtatApp).ui.aujourdhui;
    if (jour !== (precedent as unknown as EtatApp).ui.aujourdhui) rappel(jour);
  });
}

function recopier(depot: Depot, cle: CleFichier): void {
  if (cle === 'projet') {
    const fichier = depot.enCache('projet');
    if (fichier) tranches.projet.modifier(() => ({ fichier, listes: listesDuFichier(fichier) }));
    return;
  }
  const fichier = depot.enCache(cle);
  if (!fichier) return;
  tranches.donnees.modifier((d) => (d.fichiers[cle] === fichier ? d : { ...d, fichiers: { ...d.fichiers, [cle]: fichier } }));
}

/**
 * Branche le store sur un dépôt déjà chargé (`chargerTout`) ; renvoie la fonction de débranchement,
 * qui vide les données publiées.
 */
export function brancherDepot(depot: Depot): () => void {
  depotCourant = depot;
  for (const cle of clesFichiers()) recopier(depot, cle);
  tranches.donnees.modifier((d) => ({ ...d, pret: true }));
  const desabonner = depot.on((e) => {
    switch (e.type) {
      case 'charge':
      case 'ecrit':
      case 'externe':
      case 'restaure':
        recopier(depot, e.cle);
        break;
      default:
        break;
    }
  });
  return () => {
    desabonner();
    if (depotCourant !== depot) return;
    depotCourant = null;
    tranches.projet.modifier(() => initialProjet());
    tranches.donnees.modifier(() => initialDonnees());
  };
}

/** Dépôt branché (écritures des actions) ; lève une erreur lisible s'il n'est pas encore chargé. */
export function depotActif(): Depot {
  if (!depotCourant) throw new ErreurStockage('Les données ne sont pas encore chargées. Réessayez dans un instant.');
  return depotCourant;
}

/** Remet le store à l'état initial (tests). */
export function reinitialiserApp(): void {
  depotCourant = null;
  tranches.session.modifier(() => initialSession());
  tranches.projet.modifier(() => initialProjet());
  tranches.donnees.modifier(() => initialDonnees());
  tranches.ui.modifier(() => initialUi());
}
