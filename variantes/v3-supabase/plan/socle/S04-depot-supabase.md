# S04 · Dépôt du socle sur Supabase (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V3 · Supabase, socle précodé

## Objectif

Prendre en main le dépôt : versions, verrous, rejeu, copies avant écriture et journal du socle fonctionnent sans changement, à travers `SupabaseAdapter` (`src/core/storage/supabaseAdapter.ts`).

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Tests `src/core/storage/supabaseAdapter*.test.ts` verts (suite de conformité, faux client)
- [ ] Essai réel sur le projet Supabase : un objet modifié apparaît dans la table `journal`
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Rien en général ; les nouvelles collections des modules sont rangées objet par objet automatiquement

## Fin de tâche

Cocher S04 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S04: Dépôt du socle sur Supabase (vérifié, adapté)`, tâche suivante.
