# S05 · Sauvegardes, instantanés et restauration (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V3 · Supabase, socle précodé

## Objectif

Prendre en main les sauvegardes : copies avant écriture, instantanés et journal du socle (dans la base), journal par objet en base, plus les sauvegardes de Supabase.

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Administration › Données : instantané, restauration d’une copie, journal
- [ ] Sauvegardes Supabase activées (offre, durée de conservation)
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Export planifié (Edge Function) seulement si le cadrage le demande

## Fin de tâche

Cocher S05 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S05: Sauvegardes, instantanés et restauration (vérifié, adapté)`, tâche suivante.
