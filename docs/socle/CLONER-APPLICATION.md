# Cloner une application (v18)

Une application construite avec le kit peut servir de point de départ à une autre. Le clone est une **application distincte** : son propre dépôt, ses propres données, ses propres comptes. Il garde le manifeste `.kit/` et suit donc les versions du kit comme n'importe quelle application. Il ne garde aucun lien avec l'original : une évolution faite dans l'un n'arrive pas dans l'autre.

## Deux cas

| Cas | Pour quoi | Commande |
| --- | --- | --- |
| A | La même application pour une autre équipe | `npm run kit:cloner -- ../mon-clone "Nom du clone"` |
| B | La base d'une nouvelle application | `npm run kit:cloner -- ../mon-clone "Nom du clone" --modules clients,projets` |

Avec l'IA : `/cloner-application`. Le module `admin` est toujours gardé. En cas B, l'outil refuse de retirer un module dont un module gardé a besoin (un import), et nomme les fichiers concernés.

## Ce que fait l'outil

1. Vérifie que l'application est à jour du kit (v16 ou plus, manifeste `.kit/`) et que tout est committé. Rien n'est modifié dans l'original.
2. Copie les fichiers suivis par git, sauf l'historique propre à l'original : rapports de mise à jour, captures, documents de référence fournis (`docs/references/`), rapports. Les jeux de test (`fixtures/`) suivent ; les données réelles ne sont jamais dans le dépôt (`fixtures/prives/` est ignoré par git) : il n'y en a donc aucune dans le clone. Le clone doit naître hors du dossier de l'application ; si la préparation échoue, le dossier à moitié créé est effacé.
3. Nouvelle identité : nom (`src/core/app/marque.ts`), fichier livré, `package.json` (version 0.1.0) ; l'ancien nom est remplacé, en mot entier, dans les documents de l'application seulement (`README*.md`, `PRODUCT.md`, `DESIGN.md`, `docs/` hors `docs/socle/`). Les consignes de l'agent, la documentation du socle et `plan/` (l'histoire de l'original) ne sont pas touchés.
4. Remise à zéro : contacts RGPD « à confirmer » (`src/conformite.json`) ; seuls les comptes de démonstration existent ; manifeste annoté (`cloneDe`).
5. Cas B : retire les dossiers des modules non gardés, leurs lignes dans le registre et dans les tests de droits et de collections, leurs tests de parcours ; ajoute un bandeau « à recadrer » en tête de la SPEC, des règles métier et du modèle de données, et la tâche **R00 Recadrer le clone** dans `plan/PROGRESS.md`.
6. Crée un dépôt git neuf avec un premier commit, installe, régénère conformité et captures, puis contrôle : `check:lot` (cas A), `check:all` (cas B, le contrôle de lot passe après R00). `--sans-controle` pour s'en passer.
7. Écrit le rapport `plan/CLONE.md`.

## Ensuite

1. Créer un dépôt **vide** sur GitHub, puis dans le clone : `git remote add origin <adresse>` et `git push -u origin main`.
2. Renseigner les contacts RGPD et le sous-titre.
3. Cas B : ouvrir le clone avec l'IA ; elle commence par R00 (retirer de la SPEC, des règles, des données de démonstration et des tests ce qui concernait les modules retirés, jusqu'à `check:lot` vert), puis cadre les nouveaux besoins avec `/ajouter-fonctionnalite`.
