/**
 * Contrats du registre des modules (docs/socle/ARCHITECTURE.md).
 * Un module se déclare par une `ModuleDefinition` ; le socle assemble menu, routes, droits et collections.
 */
import type { ComponentType } from 'react';
import { SECTIONS_MENU } from '@/parametres';
import type { ActionRaccourci } from '@core/app/raccourcis';
import type { CollectionDeclaree } from '@core/domain/collections';
import type { NomCollection, RecordsParCollection, Role } from '@core/domain/types';
import type { BusEvenements } from '@core/events/bus';
import type { ListesProjet } from '@core/projet/domain/types';
import type { NomIcone } from '@core/ui';

/** Route résolue : nom de la route et paramètres du chemin (`{ nom: 'ticket', id: 'ANO-031' }`). */
export interface Route {
  nom: string;
  [parametre: string]: string | undefined;
}

export interface ParametreRoute {
  /** Valeurs admises (sinon toute valeur non vide). */
  valeurs?: readonly string[];
  /** Valeur retenue quand le segment facultatif est absent. */
  defaut?: string;
}

export interface DefinitionRoute {
  /** Nom unique de la route (`ticket`). */
  nom: string;
  /** Motif du chemin : segments littéraux, `:param` obligatoire, `:param?` facultatif en fin de chemin. */
  chemin: string;
  parametres?: Readonly<Record<string, ParametreRoute>>;
  ecran: ComponentType<{ route: Route }>;
  /** Droit requis pour afficher l'écran (sinon « Accès refusé », et l'entrée de menu est masquée). */
  droit?: string;
  /**
   * Écran sans entrée de menu propre : identifiant de l'entrée de menu (d'un autre module ou du socle) qui reste surlignée quand il
   * est ouvert (ex. une vue d'ensemble, autre face de l'accueil, sous « Accueil »). Leçon du terrain (v24.2).
   */
  actifSous?: string;
}

/** Sections du menu latéral, dans l'ordre d'affichage : fixées au cadrage dans `src/parametres.ts`. */
export { SECTIONS_MENU };
export type SectionMenu = (typeof SECTIONS_MENU)[number];

/** Lecture publiée aux compteurs du menu (données chargées du projet courant, via le store). */
export interface EtatLecture {
  /** Objets d'une collection (vide si elle n'est pas chargée). */
  records<K extends NomCollection>(nom: K): readonly RecordsParCollection[K][];
  /** Listes de valeurs du projet (`listeDuProjet` pour lire l'une d'elles avec ses valeurs par défaut). */
  listes: ListesProjet;
  /** Personne liée au compte pour le projet courant, null si le lien est absent. */
  personneCouranteId?: string | null;
  /** Rôle du compte sur le projet courant (absent hors session) : périmètres des modules (menus, recherche). */
  roleCourant?: Role | null;
  /** Date du jour `YYYY-MM-DD`. */
  aujourdhui: string;
}

export interface EntreeMenu {
  /** Identifiant unique de l'entrée (`data-testid="nav-<id>"`). */
  id: string;
  section: SectionMenu;
  libelle: string;
  /** Chemin cible (doit correspondre à une route du module). */
  chemin: string;
  icone: NomIcone;
  ordre: number;
  compteur?: (etat: EtatLecture) => string | number | null;
  /**
   * Entrée montrée seulement si la fonction renvoie vrai (en plus du droit de la route), ex. selon le profil du compte.
   * Masquer une entrée ne protège pas la route : l'écran applique lui-même ses droits.
   */
  visible?: (etat: EtatLecture) => boolean;
  /** Routes pour lesquelles l'entrée est marquée active (par défaut : la route du chemin). */
  actifSur?: readonly string[];
}

export interface DefinitionDroit {
  id: string;
  libelle: string;
  roles: readonly Role[];
  /**
   * Exception « ses objets » : la personne liée au compte garde ce droit sur
   * les objets qui la concernent, quel que soit son rôle (hors lecteur).
   */
  proprietaire?: boolean;
}

/** Raccourci clavier global ouvrant une route du module (`G` → Gantt). */
export interface RaccourciModule {
  action: Extract<ActionRaccourci, 'gantt' | 'kanban'>;
  route: string;
}

/** Objet proposé par la recherche globale (Ctrl+K). `id` doit être unique : préfixez-le par le type (`ticket:ANO-031`). */
export interface DocumentRecherche {
  id: string;
  titre: string;
  /** Texte indexé en plus du titre (mots-clés, description…). */
  texte: string;
  /** Catégorie affichée à côté du résultat (« Ticket », « Personne »…). */
  categorie: string;
  /** Chemin ouvert quand on choisit le résultat. */
  chemin: string;
  query?: Readonly<Record<string, string>>;
}

export interface ContexteModule {
  bus: BusEvenements;
  aujourdhui: () => string;
}

export interface ModuleDefinition {
  /** Identifiant du module (`tickets`), égal au nom de son dossier. */
  id: string;
  nom: string;
  /** Action persistante de la coquille (ex. centre de notifications), si le module en fournit une. */
  actionCoquille?: ComponentType;
  /**
   * Contenu de la page d'accueil (`#/accueil`, route par défaut du socle), ex. un tableau de bord. Le premier module qui en
   * fournit un remplace l'accueil générique du socle.
   */
  accueil?: ComponentType;
  routes: readonly DefinitionRoute[];
  menu: readonly EntreeMenu[];
  droits: readonly DefinitionDroit[];
  /** Collections (fichiers JSON) possédées par le module. */
  collections: readonly CollectionDeclaree[];
  raccourcis?: readonly RaccourciModule[];
  /**
   * Libellé affiché sous le nom du compte connecté, dans le menu (ex. « Responsable d'équipe · Nord ») ; `null` : le libellé
   * du rôle. Le premier module qui en renvoie un l'emporte. Affichage seulement : aucun droit n'en dépend.
   */
  libelleCompte?: (etat: EtatLecture) => string | null;
  /** Objets du module proposés par la recherche globale (Ctrl+K), calculés depuis les données chargées. */
  recherche?: (etat: EtatLecture) => readonly DocumentRecherche[];
  /** Abonnements aux événements, tâches de fond ; peut renvoyer une fonction d'arrêt. */
  initialiser?: (ctx: ContexteModule) => void | (() => void);
  /**
   * Droit d'accès (RGPD) : objets du module qui concernent une personne (assignée, demandeuse, auteure…), joints à
   * l'export de ses données (Administration › Données personnelles). Sans données de personnes : à omettre.
   */
  donneesPersonne?: (demande: DemandeDonneesPersonne) => Promise<unknown> | unknown;
}

/** Ce que l'export du droit d'accès fournit à un module pour un projet. */
export interface DemandeDonneesPersonne {
  codeProjet: string;
  login: string;
  /** Fiche d'annuaire de la personne dans ce projet, `null` si aucune. */
  personneId: string | null;
  /** Objets d'une collection du projet (lecture seule, `[]` si le fichier est absent). */
  lire: <T = unknown>(fichier: string) => Promise<T[]>;
}

export interface RouteEnregistree extends DefinitionRoute {
  module: string;
}

export interface EntreeMenuEnregistree extends EntreeMenu {
  module: string;
}

export interface Registre {
  modules: readonly ModuleDefinition[];
  routes: readonly RouteEnregistree[];
  /** Entrées du menu triées par section puis par ordre. */
  menu: readonly EntreeMenuEnregistree[];
  droits: readonly DefinitionDroit[];
  collections: readonly CollectionDeclaree[];
  raccourcis: readonly RaccourciModule[];
}
