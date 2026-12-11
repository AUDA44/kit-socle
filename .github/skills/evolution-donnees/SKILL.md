---
name: evolution-donnees
description: Méthode pour faire évoluer le format des données d'une application en service sans perdre ni casser ce qui est déjà enregistré (ajout, renommage, suppression ou changement de type d'un champ, nouvelle collection, migration). À utiliser dès qu'une tâche modifie un schéma Zod, une collection ou une table, au cadrage quand des données existantes sont reprises, et par le Relecteur pour l'axe G3.
---

# Évolution des données — les fichiers d'hier doivent se lire demain

Une application en service a des données écrites par ses versions précédentes. Toute modification de schéma doit pouvoir les lire, sans perte, et ne jamais les réécrire de façon irréversible sans sauvegarde.

Avant de commencer : lire les leçons de ce skill dans `plan/LECONS.md` (section « evolution-donnees »).

## 1. Le mécanisme du kit

- Chaque fichier JSON porte une enveloppe avec un champ `schema` (format courant : `VERSION_SCHEMA` dans `src/core/domain/schemas.ts`).
- À la lecture, `migrer()` (`src/core/storage/migrations.ts`) applique `MIGRATIONS[n]` (format n → n + 1) jusqu'au format courant, **avant** la validation Zod. Le fichier migré est réécrit à la prochaine écriture.
- Un fichier d'un format plus récent est refusé (`SchemaTropRecentError`) pour ne pas l'abîmer.
- V2 et V3 stockent le même contenu JSON (fichiers en SQLite, collections en base) : la même migration s'applique. Les tables SQL du socle, elles, n'évoluent que par une migration SQL numérotée.

## 2. Choisir le bon geste

| Changement | Geste | Migration de format ? |
|---|---|---|
| Ajouter un champ | Champ `.optional()` ou `.prefault(…)` (convention du kit) dans le schéma Zod du module | Non, mais voir § 5 (V1) |
| Ajouter une valeur à une liste fermée | Ajouter la valeur ; les anciennes restent valides | Non, mais voir § 5 (V1) |
| Renommer un champ | Migration qui recopie l'ancien nom dans le nouveau, puis retire l'ancien | Oui |
| Supprimer un champ | Temps 1 : le rendre `.optional()`, ne plus l'écrire ni l'afficher ; temps 2 : le retirer du schéma (la valeur disparaît alors à la réécriture de chaque fichier : le noter dans `docs/DECISIONS.md`) | Non (en deux versions) |
| Changer un type (texte → nombre, date) | Migration qui convertit, avec une règle écrite pour les valeurs non convertibles | Oui |
| Retirer une valeur d'une liste fermée | Migration qui remplace l'ancienne valeur par une valeur valide choisie et notée dans `docs/DECISIONS.md` | Oui |
| Nouvelle collection | Déclarée dans le module ; fichier absent = collection vide | Non |
| Table ou fonction SQL (V3) | Nouvelle migration `supabase/migrations/NNNN_….sql` ; jamais de modification d'une migration déjà livrée | Migration SQL |

Préférer toujours le geste sans migration. Une migration de format touche `src/core` (zone sensible) : tâche à confier à l'Expert, avec une décision dans `docs/DECISIONS.md`. `VERSION_SCHEMA` et `MIGRATIONS` sont partagés avec le kit : la noter comme retouche du socle, car une future montée de format du kit entrera en conflit à la mise à jour.

## 3. Écrire une migration

1. Augmenter `VERSION_SCHEMA` de 1 et ajouter `MIGRATIONS[ancien]` : une fonction **pure**, qui ne touche qu'aux fichiers concernés (tester le nom de collection) et rend les autres intacts.
2. Ne rien perdre : une valeur non convertible est gardée dans un champ de reprise ou signalée, jamais effacée en silence.
3. Idempotence de lecture : relire un fichier déjà migré ne change rien.

## 4. Prouver

- Un test qui part d'un fichier **fictif à l'ancien format** (écrit en dur dans le test) et vérifie le résultat migré champ par champ.
- Un test qui passe le résultat dans le schéma Zod courant.
- Les cas limites : champ absent, `null`, valeur inattendue, liste vide.
- V3 : cas ajoutés à `supabase/tests/01_politiques.sql` (`npm run supabase:tester` ne lance que ce fichier et `00_auth_simule.sql`), y compris les droits si la table est nouvelle.

## 5. Mettre en service sans casse

- Sauvegarde avant la première ouverture par la nouvelle version (copie du dossier partagé en V1, sauvegarde de la base en V2 et V3).
- V1 : **tout** changement de schéma, même sans migration, impose que tous les postes passent à la nouvelle version du fichier `.html`. Un poste resté en arrière retire en silence un champ qu'il ne connaît pas à sa prochaine écriture, et refuse un fichier contenant une valeur de liste qu'il ignore. Pour un champ qui ne doit jamais se perdre, monter aussi `VERSION_SCHEMA` (migration vide) : les anciens postes refusent alors le fichier au lieu de l'abîmer.
- V3 : `npm run supabase:migrer` avant de diffuser la nouvelle version de l'application.
- Noter dans `docs/DECISIONS.md` : ce qui change, la règle pour les valeurs non convertibles, le retour arrière (restaurer la sauvegarde).

## 6. Relecture (axe G3)

Le Relecteur refuse : un schéma modifié sans geste du § 2, une migration sans test à l'ancien format, une donnée effacée sans règle écrite, une migration SQL déjà livrée modifiée.
