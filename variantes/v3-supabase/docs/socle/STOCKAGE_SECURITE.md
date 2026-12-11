# Stockage, sécurité, sauvegardes — V3 · Supabase

## Principe

Le socle précodé range ses données comme dans un dossier partagé. En V3, la base PostgreSQL de Supabase les garde **nativement** : chaque collection (`projets.json`, `_admin/users.json`, `projets/<CODE>/<collection>.json`) est éclatée **objet par objet**, chaque modification d'objet est tracée par un déclencheur, et **la base vérifie les droits** (fonctions et sécurité par ligne). Le navigateur n'a que la clé publique `anon`.

## Composants

| Élément | Choix |
|---|---|
| Base | PostgreSQL du projet Supabase (région UE à choisir à la création) |
| Migrations | `supabase/migrations/0001_socle.sql` (socle) et `0002_conformite.sql` (RGPD : purge du journal de la base et lignes d'une personne, réservées à un administrateur), `0003_conformite_durcissement.sql` (journal en ajout seul, copies des comptes et collections techniques protégées, privilèges des fonctions), `0004_qualite.sql` (validations du module Qualité en ajout seul) et `0005_qualite_lecture.sql` (le rôle `qualite` ne lit pas les données des projets), fournies et testées |
| Connexion | Supabase Auth, e-mail + mot de passe ; l'identifiant « marie » se connecte avec « marie@<domaine> » |
| Client | `SupabaseAdapter` et `SessionSupabase` (`src/core/storage/supabaseAdapter.ts`), client `src/core/data/supabase/client.ts` |

## Schéma

| Table | Rôle |
|---|---|
| `collections` | En-tête de chaque fichier de collection (version, date…) |
| `enregistrements` | Un objet par ligne : (chemin du fichier, identifiant) → `data jsonb`, ordre |
| `fichiers` | Les autres fichiers du socle : verrous, copies, journal du socle, instantanés, `projet.json` |
| `journal` | Création, modification, suppression de chaque objet, avec l'auteur ; alimentée par déclencheur, non modifiable |
| `socle_parametres` | Domaine des comptes (`domaine_comptes`) |

## Droits vérifiés par la base

Les rôles sont ceux du socle, lus dans `_admin/users.json` (rôle par projet, sinon rôle global « * »).

| Situation | Règle |
|---|---|
| Installation (aucun compte) | Création du premier projet permise ; le premier administrateur doit être **le compte connecté** à Supabase Auth |
| Sans session | Aucune donnée ; `users.json` est remplacé par une fiche inactive (la liste des comptes n'est jamais exposée) |
| Administrateur | Tout |
| Autre compte | Lecture des projets où il a un rôle autre que `qualite` (sauf copies des comptes ; un rôle propre au projet l'emporte sur le rôle global) ; écriture dans un projet si son rôle n'est ni `lecteur` ni `qualite` ; dans `_qualite/` (validations du module Qualité, migration `0004_qualite.sql`), seulement avec le rôle global `qualite` ; dans `users.json`, uniquement sa propre fiche, jamais ses rôles ni son statut |
| Compte Supabase sans fiche active | Aucun accès |
| Tables | Lecture par sécurité par ligne ; **aucune écriture directe** : uniquement par les fonctions `lire`, `nature`, `lister`, `ecrire_collection`, `ecrire_fichier`, `creer_fichier_si_absent`, `supprimer` |
| Mots de passe | Vérifiés par Supabase Auth ; aucune empreinte gardée dans `users.json` |

## Comptes : limite à connaître

Supabase Auth et `users.json` sont deux registres : chaque compte créé dans l'administration de l'application doit **aussi être créé dans Supabase Auth** (console Supabase, même identifiant, même mot de passe temporaire), y compris le compte de secours `admin.reel`. Les inscriptions publiques doivent être **désactivées** dans Supabase Auth.

## Configuration

`.env.local` (ignoré par git) : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DOMAINE_COMPTES` (même valeur que `socle_parametres.domaine_comptes`). Jamais de clé `service_role` dans le navigateur ni dans le dépôt.

## Sauvegardes

Copies avant écriture, instantanés et journal du socle dans la base (restauration depuis Administration › Données) ; journal par objet en base ; sauvegardes quotidiennes de Supabase (durée selon l'offre).

## Déploiement

Projet Supabase : `npm run supabase:migrer` (CLI Supabase lancée par npx, après `npx --yes supabase@2.121.0 link --project-ref <réf>`) ou éditeur SQL (migrations 0001 à 0005, dans l'ordre), puis `domaine_comptes`. Application : `npm run build` puis hébergement statique avec les trois variables.

## Tests

| Test | Ce qu'il vérifie |
|---|---|
| `npm run supabase:tester` | La migration sur un PostgreSQL 15 ou 16 local, base jetable : installation, droits, élévation refusée, lecteur, intrus, compte désactivé, journal (`supabase/tests/`) |
| `src/core/storage/supabaseAdapter*.test.ts` | Le client avec un faux Supabase (`tests/fakes/fauxSupabase.ts`) : suite de conformité du stockage, rangement objet par objet, messages d'erreur, session |
| `tests/e2e/supabase.spec.ts` | Politique de sécurité du fichier livré, écran sans configuration |
