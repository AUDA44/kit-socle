# S05 · Sauvegardes, instantanés et restauration (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V2 · Serveur interne, socle précodé

## Objectif

Prendre en main les sauvegardes : copies avant écriture, journal et instantanés du socle (dans la base), plus une copie à chaud quotidienne du fichier de la base (`donnees/sauvegardes/`).

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Administration › Données : instantané, restauration d’une copie, journal
- [ ] Copie quotidienne de la base et rétention (`SAUVEGARDES_CONSERVEES`)
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Rétention et copie secondaire vers un dossier réseau (tâche planifiée du serveur), selon le cadrage

## Fin de tâche

Cocher S05 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S05: Sauvegardes, instantanés et restauration (vérifié, adapté)`, tâche suivante.
