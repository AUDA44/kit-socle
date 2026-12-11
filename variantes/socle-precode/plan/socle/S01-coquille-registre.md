# S01 · Coquille, registre de modules, bus d'événements, composants de base (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé)

## Objectif

Prendre en main la coquille construite depuis le registre de modules : menu par sections, routes par ancre, palette de recherche (Ctrl+K), mode présentation, raccourcis, composants de `src/core/ui`.

Le code est **déjà écrit et testé** (repris de l'application Pilote, rendu générique). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/ARCHITECTURE.md (Contrats, Règles)
- docs/socle/UI_SYSTEME.md

## À vérifier

- [ ] `npm run dev` : la démonstration (`#/demo`) s'ouvre, menu, accueil et administration accessibles
- [ ] `window.__ROUTES__` liste les routes (contrôles de fin de lot)
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Nom de l'application : `src/core/app/marque.ts` et champ `appFile` de `package.json` (même nom)
- [ ] Sections du menu et mot « projet » : `SECTIONS_MENU` et `MOT_PROJET` dans `src/parametres.ts` (« Accueil » et « Données » obligatoires)
- [ ] Page d'accueil : garder `AccueilPage` ou la remplacer par le tableau de bord du premier module (route `/accueil`)

## Fin de tâche

Cocher S01 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S01: Coquille, registre de modules, bus d'événements, composants de base (vérifié, adapté)`, tâche suivante.
