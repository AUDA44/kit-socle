# S06 · Comptes, connexion, rôles et droits (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V1 · Local, socle précodé

## Objectif

Prendre en main les comptes (empreintes PBKDF2), le premier administrateur et le compte de secours, la connexion (limitation des essais), « Rester connecté », les droits par rôle et par projet.

Le code est **déjà écrit et testé** (repris de l'application Pilote, rendu générique). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Tests de session, de permissions et de connexion verts
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Matrice des droits : chaque module déclare les siens ; vérifier le test `permissions.test.ts` après ajout des modules

## Fin de tâche

Cocher S06 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S06: Comptes, connexion, rôles et droits (vérifié, adapté)`, tâche suivante.
