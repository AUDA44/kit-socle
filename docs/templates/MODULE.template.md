# Modèle de module

À copier dans `src/modules/<nom>/`. Fichiers donnés ici en Markdown pour ne pas être compilés.

## `index.ts` — porte d'entrée
```ts
export { moduleContrats } from './module';
export type { Contrat } from './data/schema';
export { selectContratsActifs } from './data/selecteurs';   // lecture seule pour les autres modules
```

## `module.ts`
```ts
import { lazy } from 'react';
import type { ModuleDefinition } from '@core/registry';
import { contratsCollection } from './data/schema';
import { importeurContrats } from './excel/importeur';
import { abonnements } from './data/abonnements';

export const moduleContrats: ModuleDefinition = {
  id: 'contrats',
  nom: 'Contrats',
  routes: [
    { chemin: '/contrats', ecran: lazy(() => import('./ui/PageContrats')), droit: 'contrats.lire' },
    { chemin: '/contrats/:ref', ecran: lazy(() => import('./ui/PageContrats')), droit: 'contrats.lire' },
  ],
  menu: [{ section: 'Gestion', libelle: 'Contrats', chemin: '/contrats', icone: 'document', ordre: 10,
           compteur: (l) => l.collection('contrats').filter((c) => c.statut === 'actif').length }],
  droits: [
    { id: 'contrats.lire', libelle: 'Consulter les contrats', roles: ['admin', 'responsable', 'contributeur', 'lecteur'] },
    { id: 'contrats.ecrire', libelle: 'Gérer les contrats', roles: ['admin', 'responsable'] },
  ],
  collections: [contratsCollection],
  importeurs: [importeurContrats],
  tableauDeBord: [{ id: 'contrats-echeances', titre: 'Échéances à 30 jours', bloc: lazy(() => import('./ui/BlocEcheances')), ordre: 20 }],
  initialiser: (ctx) => abonnements(ctx),
};
```

## `events.ts`
```ts
declare module '@core/events' {
  interface EventMap {
    'contrats/contrat-resilie': { ref: string; date: string; par: string };
  }
}
export {};
```

## `data/`
`schema.ts` (type + Zod + `contratsCollection` avec données de démo) · `actions.ts` (mutations pures appliquées par le store de données du socle → `depot.modifier` / `depot.lot`, puis `bus.publier`) · `selecteurs.ts` (lectures mémoïsées) · `abonnements.ts` (réactions aux événements des autres modules, n'écrit que dans ses collections).

## `domain/`
Fonctions pures + `*.test.ts`. Aucune dépendance à React, au store, au stockage, à ExcelJS.

## `ui/`
Écrans React composés des briques de `@core/ui` ; lisent par les sélecteurs, écrivent par `data/actions.ts`.

## `README.md`
Rôle · collections possédées · événements publiés · événements écoutés · API publique · écrans et routes.
