# S09 · Excel générique et administration (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé)

## Objectif

Prendre en main l'Excel générique (lecture, détection de colonnes, export de vues et par modèle) et le module d'administration (utilisateurs, annuaire et rattachements, projets, données : instantanés, verrous, journal, éditeur JSON).

Le code est **déjà écrit et testé** (repris de l'application Pilote, rendu générique). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/EXCEL.md

## À vérifier

- [ ] Module `admin` présent dans `src/modules/index.ts` ; écrans d'administration accessibles à l'administrateur seulement
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Onglets d'administration à garder (`src/modules/admin/domain/onglets.ts`)
- [ ] Les imports Excel métier sont des tâches Fxx des modules (le socle fournit les briques)

## Fin de tâche

Cocher S09 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S09: Excel générique et administration (vérifié, adapté)`, tâche suivante.
