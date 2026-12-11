---
applyTo: "src/**"
---

- Organisation : `docs/socle/ARCHITECTURE.md`. Socle dans `src/core/`, une fonctionnalité = un dossier `src/modules/<module>/` (`index.ts`, `module.ts`, `events.ts`, `domain/`, `data/`, `ui/`, `excel/`, `README.md`) d'après `docs/templates/MODULE.template.md`.
- Un module n'importe un autre module que par `src/modules/<autre>/index.ts` ; `src/core` n'importe jamais `src/modules` ; un module n'écrit que ses collections et agit ailleurs par événement.
- Routes, menu, droits, collections, importeurs, blocs de tableau de bord : déclarés dans `module.ts`, jamais codés en dur dans le socle.
- `npm run check` inclut `npm run deps` : une frontière violée fait échouer le build. Corrige la conception, n'assouplis jamais `.dependency-cruiser.cjs`.
- Avant de cocher une tâche Fxx : relire `docs/socle/DEFINITION_OF_DONE.md` ligne par ligne.
