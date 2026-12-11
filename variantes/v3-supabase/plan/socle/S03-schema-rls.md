# S03 · Schéma Supabase et sécurité par ligne (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V3 · Supabase, socle précodé

## Objectif

Prendre en main la migration `supabase/migrations/0001_socle.sql` : collections rangées objet par objet, journal par déclencheur, droits du socle vérifiés par la base, aucune écriture directe dans les tables.

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] `npm run supabase:tester` vert sur un PostgreSQL local (ou dans le conteneur)
- [ ] Migration appliquée au projet Supabase (`npm run supabase:migrer`) ; `socle_parametres.domaine_comptes` renseigné
- [ ] Inscriptions publiques désactivées dans Supabase Auth
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Domaine des comptes (`VITE_DOMAINE_COMPTES` et `socle_parametres`)
- [ ] Droits propres au métier : nouvelle migration numérotée après la dernière du socle (`0004_…sql`), avec ses `revoke`/`grant` explicites (Supabase donne par défaut l'exécution de toute nouvelle fonction à `anon` et `authenticated`), et tests SQL ; jamais en modifiant une migration existante (0001 à 0003)

## Fin de tâche

Cocher S03 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S03: Schéma Supabase et sécurité par ligne (vérifié, adapté)`, tâche suivante.
