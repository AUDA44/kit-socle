# S04 · Dépôt du socle sur le serveur (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V2 · Serveur interne, socle précodé

## Objectif

Prendre en main le dépôt : versions, verrous, rejeu, copies avant écriture et journal fonctionnent sans changement, à travers `HttpAdapter` (`src/core/storage/httpAdapter.ts`).

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Tests `server/integration.test.ts` verts (dépôt, comptes et droits de bout en bout)
- [ ] Une écriture concurrente depuis deux navigateurs est rejouée sans perte (essai manuel)
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Rien en général ; une collection très volumineuse peut justifier une table dédiée (à décider et tracer dans `docs/DECISIONS.md`)

## Fin de tâche

Cocher S04 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S04: Dépôt du socle sur le serveur (vérifié, adapté)`, tâche suivante.
