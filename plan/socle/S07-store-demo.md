# S07 · Store, annuler/rétablir, mode démo

**Lot** : 0 · Socle

## Objectif

Store racine dont les slices sont enregistrées par les modules, annulation/rétablissement, mode démo alimenté par les données de démo déclarées par chaque module.

## À lire avant de coder

- docs/socle/ARCHITECTURE.md §Synchronisation, routage, démo

## Livrables

- src/core/data : store des collections au-dessus de l'interface `Depot` (chargement, cache, abonnements aux changements), enregistrement des collections du registre, sélecteurs mémoïsés, undo/redo (Ctrl+Z / Ctrl+Y, toast Annuler)
- Mode `#/demo` et `#/demo?today=` : `DepotMemoire` (implémentation en mémoire de `Depot`, dans `src/core/data/memoire`) rempli depuis `collections[].demo` de chaque module, bandeau « Mode démonstration »

## Critères d'acceptation

- [ ] Ctrl+Z annule la dernière écriture
- [ ] Toutes les données de démo passent la validation Zod
- [ ] `npm run check` vert (dont `npm run deps`) ; aucune erreur console en `file://`

## Tests

- Vitest : undo/redo
- Playwright : #/demo sans erreur

## Fin de tâche

Cocher S07 dans `plan/PROGRESS.md`, commit `S07: Store, annuler/rétablir, mode démo`, tâche suivante.
