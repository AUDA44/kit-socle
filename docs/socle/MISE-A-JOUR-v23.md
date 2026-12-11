# Mise à jour vers la v23 — skills et leçons du terrain

La v23 donne une méthode aux agents qui affrontent les vraies difficultés, et fait remonter vers le kit ce que chaque application apprend.

## Trois nouveaux skills

| Skill | Pour qui | Quand |
|---|---|---|
| `diagnostic` | Expert, Constructeur | Toute tâche confiée à l'Expert ; toute tâche qui échoue deux fois : cause prouvée par un test avant de corriger |
| `tests-et-preuves` | Constructeur, Expert, Relecteur | Toute tâche qui ajoute ou modifie du code ; relecture G11 |
| `evolution-donnees` | Constructeur, Expert, Relecteur | Tout changement de schéma Zod, de collection ou de table ; relecture G3 |

Ils sont cités dans `AGENTS.md`, `.github/copilot-instructions.md`, les agents Expert et Relecteur et la grille `docs/socle/RELECTURE.md`. La traçabilité (`npm run tracabilite`) ne les exige pas : une tâche déjà cochée reste valide.

## Fichier des leçons

- `plan/LECONS.md` : une section par skill, une ligne par leçon (`- AAAA-MM-JJ · règle · contexte`). Créé par la mise à jour s'il manque, puis propriété de l'application (jamais réécrit).
- Le Relecteur et l'Expert y écrivent ; le Constructeur propose dans le journal. Avant d'ouvrir un skill, un agent lit sa section.
- `npm run lecons:exporter` écrit `reports/lecons-<date>.json` : les règles seulement, sans le contexte ; une ligne qui ressemble à une donnée (adresse e-mail, lien, long nombre) est écartée et signalée. Relire le fichier, puis le déposer dans le dépôt du kit (`retours/lecons/`).

## À faire à la mise à jour

Rien de particulier : les fichiers d'agents et de consignes changent (garde-fous à valider comme d'habitude), `plan/LECONS.md` est créé.

## v23.1 — ui-ux-pro-max à jour, tests stables à minuit

- **Skill `ui-ux-pro-max`** mise à jour depuis son projet d'origine (commit 95b29e8, 10 déc. 2026) : 141 règles UX au lieu de 119 (formulaires en erreur, saisie des langues asiatiques, écriture de droite à gauche avec l'option `--rtl`), données de styles, palettes et animations enrichies. Relue avant adoption : aucun accès réseau dans ses scripts. L'option d'aperçu (`--preview`, qui charge des polices en ligne) n'est pas reprise, et les chemins restent ceux du kit. Les fichiers compilés `__pycache__` ne sont plus livrés.
- **Non reprises** : les nouvelles versions d'`impeccable` (création d'un compte et envoi de données d'usage) et de `motion-design` (renvoi vers un service d'export en ligne). Le kit garde les versions verrouillées.
- **Tests des bandeaux** (`BandeauxDepot.test.tsx`) : date figée. Lancés vers 23 h 59, ils échouaient au passage de minuit, car le dépôt suivait la date du jour.

Rien à faire à la mise à jour.

## v23.2 — prêt à publier

- **Licence Apache 2.0** (`LICENSE`) et fichier **`NOTICE`** qui liste les travaux de tiers (skills ui-ux-pro-max, impeccable, motion-design). Ces deux fichiers appartiennent ensuite à l'application : la mise à jour ne les ajoute pas à une application existante et ne les modifie jamais. Le code écrit pour l'application reste sous la licence de son choix.
- **README** : un résumé en anglais et une section « Licence ».
- **Mentions personnelles retirées** des commentaires et des consignes de mise à jour (« propose à l'utilisateur » au lieu d'un prénom).

Rien à faire à la mise à jour.

## v23.3 — dépôt du kit sans fausse alerte

- **Action « Qualité »** : elle ne tourne plus sur un dépôt marqué « Template repository », c'est-à-dire le dépôt du kit lui-même, où aucune variante n'est installée et où le contrôle échouait forcément. Dans une application (créée avec « Use this template » ou depuis le zip), rien ne change : le contrôle tourne à chaque poussée.
- **Dependabot** : sur le dépôt public du kit, son fichier est mis en veille (`.github/dependabot.yml.modele`). `npm run demarrer` le remet en place dans une application créée depuis ce modèle ; le zip le contient comme avant.

Rien à faire à la mise à jour.
