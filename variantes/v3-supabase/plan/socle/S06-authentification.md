# S06 · Comptes et connexion Supabase Auth (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V3 · Supabase, socle précodé

## Objectif

Prendre en main la connexion : Supabase Auth vérifie le mot de passe (identifiant « marie » → adresse « marie@<domaine> »), les rôles restent ceux de `_admin/users.json`, vérifiés par la base.

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Installation : compte créé d’abord dans Supabase Auth, puis premier administrateur avec le même identifiant et le même mot de passe
- [ ] Chaque compte créé dans l’administration est aussi créé dans Supabase Auth (même identifiant, mot de passe temporaire), y compris `admin.reel`
- [ ] Changement de mot de passe : mis à jour dans Supabase Auth
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] SSO Microsoft (fournisseur Azure de Supabase) : seulement si le cadrage le demande (nouvelle tâche, à valider)

## Fin de tâche

Cocher S06 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S06: Comptes et connexion Supabase Auth (vérifié, adapté)`, tâche suivante.
