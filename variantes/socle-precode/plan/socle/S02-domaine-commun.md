# S02 · Types communs, normalisation, identifiants, listes du projet (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé)

## Objectif

Prendre en main les types communs (projets, comptes, personnes), les schémas Zod avec messages d'erreur en français, les identifiants (références `PREFIXE-001`) et les listes de valeurs du projet (`projet.json`, modifiables par l'administrateur).

Le code est **déjà écrit et testé** (repris de l'application Pilote, rendu générique). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md
- docs/socle/ARCHITECTURE.md

## À vérifier

- [ ] Les tests de `src/core/domain` et `src/core/projet` passent
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Rôles : `ROLES_APPLICATION` dans `src/parametres.ts` ; garder les quatre rôles (Administrateur, Gestionnaire, Contributeur, Lecteur), adapter leurs libellés ou en définir d'autres selon le cadrage (`admin` obligatoire ; jamais dans les fichiers du socle). En V2 et V3, les rôles `admin` et `lecteur` sont aussi lus par le serveur (`server/droits.ts`) ou par la base (`supabase/migrations/0001_socle.sql`, nouvelle migration) : les renommer aussi, tests compris
- [ ] Listes de valeurs du métier : chaque module lit les siennes avec `listeDuProjet(listes, 'cle', VALEURS_PAR_DEFAUT)` (`src/core/projet/domain/projet.ts`) ; l'administrateur les modifie dans Administration › Données (rubrique `listes` de `projet.json`). Le socle n'en fournit aucune

## Fin de tâche

Cocher S02 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S02: Types communs, normalisation, identifiants, listes du projet (vérifié, adapté)`, tâche suivante.
