/**
 * Définition du socle : écrans hors modules (connexion, démonstration) et collections partagées
 * (projets, comptes, paramètres de l'application, annuaire, vues enregistrées). Assemblée avec les modules par `creerRegistre`.
 */
import { COLLECTION_PARAMETRES } from '@core/apparence/data/collection';
import { ROLES_GESTION_DONNEES } from '@core/auth/domain/comptes';
import { COLLECTIONS_ANNUAIRE } from '@core/annuaire/data/schema';
import { COLLECTIONS_RACINE } from '@core/domain/collectionsRacine';
import { createElement, lazy, Suspense } from 'react';
import type { DefinitionRoute, ModuleDefinition } from '@core/registry';
import { Squelette } from '@core/ui';
import { DROIT_APPARENCE } from '@core/themes';
import { COLLECTION_VUES } from '@core/vues/data/schema';
import { AccueilPage } from './AccueilPage';
import { DemoPage } from './DemoPage';
import { EcranPerformance } from './vitrine/Performance';

/** La connexion est affichée hors coquille par `App` : l'écran enregistré ne rend rien dans la zone principale. */
const EcranConnexion = () => null;

/**
 * Vitrine de la bibliothèque d'interface (S11), en développement seulement : `import.meta.env.DEV` vaut faux à la
 * construction, la route et son import disparaissent du fichier livré (sobriété, budget).
 */
const VitrineParesseuse = import.meta.env.DEV ? lazy(() => import('./vitrine/Vitrine').then((m) => ({ default: m.Vitrine }))) : null;
const ROUTES_DEVELOPPEMENT: DefinitionRoute[] = VitrineParesseuse
  ? [
      {
        nom: 'vitrine',
        chemin: '/vitrine',
        droit: DROIT_APPARENCE,
        ecran: () =>
          createElement(Suspense, { fallback: createElement(Squelette, { variante: 'carte' }) }, createElement(VitrineParesseuse)),
      },
    ]
  : [];

export const SOCLE: ModuleDefinition = {
  id: 'socle',
  nom: 'Socle',
  routes: [
    { nom: 'connexion', chemin: '/connexion', ecran: EcranConnexion },
    { nom: 'demo', chemin: '/demo', ecran: DemoPage },
    { nom: 'accueil', chemin: '/accueil', ecran: AccueilPage },
    ...ROUTES_DEVELOPPEMENT,
    // Mesure de performance (`npm run perf`) : déclarée aussi dans le fichier livré, car la mesure l'ouvre en démonstration ;
    // hors démonstration et hors développement, l'écran renvoie « Page introuvable ». Aucune entrée de menu.
    { nom: 'vitrine-performance', chemin: '/vitrine/performance', droit: DROIT_APPARENCE, ecran: EcranPerformance },
  ],
  menu: [{ id: 'accueil', section: 'Accueil', libelle: 'Accueil', chemin: '/accueil', icone: 'tableau-de-bord', ordre: 0 }],
  // Droits des bandeaux du dépôt (socle) : forcer un verrou, restaurer la dernière copie d'un fichier.
  droits: [
    { id: 'donnees.verrous', libelle: 'Forcer un verrou', roles: ROLES_GESTION_DONNEES },
    { id: 'donnees.restaurer', libelle: 'Restaurer une copie ou un instantané', roles: ROLES_GESTION_DONNEES },
    // Apparence de toute l'application (S12) : `_admin/parametres.json`, écrit seulement par un administrateur.
    { id: DROIT_APPARENCE, libelle: 'Choisir l’apparence de l’application', roles: ['admin'] },
  ],
  collections: [...COLLECTIONS_RACINE, COLLECTION_PARAMETRES, ...COLLECTIONS_ANNUAIRE, COLLECTION_VUES],
};
