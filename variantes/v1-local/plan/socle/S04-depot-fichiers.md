# S04 · Dépôt de fichiers JSON : verrous, versions, journal, synchronisation (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V1 · Local, socle précodé

## Objectif

Prendre en main le dépôt (`src/core/storage/repository.ts`) : verrou par fichier, contrôle de version et rejeu, copie avant écriture, journal, relecture des changements des autres postes, bandeaux.

Le code est **déjà écrit et testé** (repris de l'application Pilote, rendu générique). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Tests de concurrence et de restauration de copie verts
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Rien à adapter en général ; chaque module déclare ses collections (`definirCollection`), le dépôt les prend en charge

## Fin de tâche

Cocher S04 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S04: Dépôt de fichiers JSON : verrous, versions, journal, synchronisation (vérifié, adapté)`, tâche suivante.
