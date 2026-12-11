# S03 · Serveur, base SQLite et accès aux données (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V2 · Serveur interne, socle précodé

## Objectif

Prendre en main le serveur : Fastify sert l'application construite et l'API `/api`, range les fichiers du socle dans SQLite (`donnees/application.db`) et pose les en-têtes de sécurité.

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] `server/` présent ; `npm run serveur` démarre, `/api/sante` répond, une sauvegarde de la base est créée au démarrage
- [ ] Tests `server/*.test.ts` verts (suite de conformité du stockage rejouée sur le serveur)
- [ ] `npm run e2e` : parcours `serveur.spec.ts` (installation, connexion, politique de sécurité) vert
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Port et dossier des données (`.env`)
- [ ] Textes des écrans de démarrage (« Serveur de l’application ») relus avec le vocabulaire du métier

## Fin de tâche

Cocher S03 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S03: Serveur, base SQLite et accès aux données (vérifié, adapté)`, tâche suivante.
