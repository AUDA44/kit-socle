# Passer une application au Kit Socle v16

> Note de mise à jour d'une application construite avec une version antérieure du kit. À partir de la v16, la mise à jour se fait par l'outil `npm run kit:mettre-a-jour` : procédure complète dans `docs/socle/MISE-A-JOUR-KIT.md`.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| Manifeste du kit | `.kit/manifeste.json` (version, variante, modules optionnels, historique) et zip de la version installée gardé dans `.kit/` : écrits à l'installation (`appliquer-variante`) et complétés par `module-optionnel` |
| Mise à jour automatique | `npm run kit:mettre-a-jour` : simulation, puis `--appliquer` ; fichiers non retouchés remplacés, retouchés fusionnés, conflits à arbitrer ; fichiers de l'application jamais touchés ; rapport dans `plan/mises-a-jour/` |
| Adaptations automatiques | `tools/migrations/v13.mjs` (anciens rôles `chef_projet`, `equipe`, `recetteur` renommés ; usages retirés du socle signalés) et `v14.mjs` (rappel du choix des modèles, question M) |
| Commande d'agent | `/mettre-a-jour-kit` (Copilot et Claude Code), agent **Expert** |
| Consigne de construction | Ne pas retoucher les fichiers du socle sans nécessité ; toute retouche est notée dans `docs/DECISIONS.md` |

## Application en v12.2 à v15 (première fois)

Suivre le rattrapage de `docs/socle/MISE-A-JOUR-KIT.md` § 4 : il faut le zip de la version d'origine. Avant la v12.2 : pas de mise à jour automatique (repartir d'un kit neuf). Les notes `MISE-A-JOUR-v15.md` (et précédentes) restent valables pour comprendre ce qui change, mais leurs étapes manuelles sont faites par l'outil (remplacement, fusion, conformité, module Qualité).

## Vérifications

- `.kit/manifeste.json` indique `"version": "v16"` et une entrée dans `misesAJour`.
- `plan/mises-a-jour/<date>-<ancienne>-v16.md` existe et ne liste aucun conflit ouvert ; `.kit/conflits/` est absent.
- `npm run garde-fous` et `npm run check:lot` sont verts.
