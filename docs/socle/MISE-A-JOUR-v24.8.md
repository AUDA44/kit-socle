# Mise à jour vers la v24.8 — des durées fiables, moins de contrôles en double

Retour du terrain après la v24.7 : avec deux cœurs, des tests qui mesurent une durée échouaient sur GitHub alors que le code était bon. Aucun test n'est retiré.

| # | Avant | Maintenant |
|---|---|---|
| 1 | Les tests qui mesurent une durée tournaient avec les autres : résultat variable à deux cœurs | Ils passent après tous les autres, un fichier à la fois. Reconnus à leur nom ou à leur contenu, sans rien déplacer |
| 2 | Une mesure de durée dans un parcours `tests/e2e/*.spec.ts` ne se voyait pas | `check:lot` la signale (sans bloquer) : elle va dans `tests/e2e/perf/` |
| 3 | GitHub contrôlait chaque envoi, sur toute branche | Chaque demande de fusion et chaque envoi sur `main`. Une fusion au contenu déjà vert ne refait que les garde-fous |
| 4 | L'accueil testé dans chaque thème à chaque lot | Dans les thèmes principaux ; dans chaque thème sur GitHub, en finition, au déploiement ou si un thème change |
| 5 | Captures Linux comparées dans une session cloud, toujours en écart | Sur GitHub seulement. Windows et Mac comparent leur propre série |
| 6 | Typage lancé deux fois par `npm run check` ; tests liés lancés deux fois après un commit | Une fois (`build:fichier`, `check:statique`) |
| 7 | Pas de place pour un service externe dans les documents RGPD | Champ facultatif `servicesExternes` de `src/conformite.json` (fournisseur d'IA, par exemple), repris au registre, à la fiche RSE et au RGESN |
| 8 | `npm run ci:etat` : « non exécuté » pour une branche sans demande de fusion | « Pas encore contrôlé, c'est normal ». Une demande ouverte sans contrôle (conflit, Actions coupé) reste signalée |
| 9 | Une demande de fusion nommée `garde-fous/…` était allégée sur son seul nom | Allégée seulement si elle ne change que la référence des garde-fous |
| 10 | `check:lot -- --forcer` et l'accueil dans chaque thème | Toujours chaque thème avec `--forcer` (déploiement compris) |

## À faire à la mise à jour

1. Valider les garde-fous (outils, configuration des tests, workflow et consignes changent).
2. Retirer `KIT_COEURS: '1'` de `.github/workflows/qualite.yml` s'il y a été ajouté à cause de tests de durée.
3. `package.json` adapté par l'application (signalé en conflit) : une étape ajoutée à `build` est à reporter dans `build:fichier`, que `check` utilise désormais ; une étape ajoutée à `check:rapide` continue de tourner. `check:finition` doit commencer par `node tools/controles-lot.mjs --check-lot` (accueil dans chaque thème).
4. `npm run check:lot`, puis ouvrir la demande de fusion.

Une branche envoyée sans demande de fusion n'est plus contrôlée par GitHub : ouvrir la demande dès la fin du lot.

## Complément à la v24.7

La v24.7 corrigeait aussi l'installation et la mise à jour sous Windows (chemins avec « \ », noms courts comme `UTILIS~1`, deux tests propres à Linux), et rendait les limites de temps des tests « tous les écrans » proportionnelles au nombre d'écrans.
