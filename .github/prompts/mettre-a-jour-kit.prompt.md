---
agent: Expert
description: Mise à jour de l'application vers une nouvelle version du kit : simulation, arbitrages, application, contrôles.
---

Mets à jour l'application vers la nouvelle version du kit, sans perdre son travail.

Précision éventuelle : le texte saisi après la commande

1. Lis `docs/socle/MISE-A-JOUR-KIT.md` en entier, puis la note de la nouvelle version (`docs/socle/MISE-A-JOUR-vXX.md`, dans le zip de `.kit/arrivee/`).
2. Prérequis : un seul zip dans `.kit/arrivee/` (`npm run kit:recuperer` y dépose la dernière version publiée ; ou, s'il est vide, un seul `kit-socle-application-vXX.zip` à la racine), dépôt commité, `npm run garde-fous` vert. Sans `.kit/manifeste.json` : rattrapage (§ 4 de la procédure) ; s'il manque le zip de la version d'origine, demande-le et arrête-toi.
3. **Simulation** : `npm run kit:mettre-a-jour`. Présente le rapport en un tableau (versions, nombre de fichiers ajoutés, remplacés, fusionnés, supprimés, conflits, dépendances, adaptations). Pour chaque conflit, montre la différence et propose **A** garder la version de l'application · **B** prendre celle du kit · **C** fusion à la main (ta recommandation en premier). Attends la réponse.
4. Sur accord : `npm run kit:mettre-a-jour -- --appliquer` avec les `--garder` / `--prendre` choisis ; pour C, fusionne à partir de `.kit/conflits/<chemin>.fusion`, puis supprime `.kit/conflits/`. L'outil enchaîne seul `npm install` et l'installation du navigateur de test quand il le faut, et liste les nouvelles migrations V3 : propose à l'utilisateur de les appliquer avec `--migrer` (elles touchent la vraie base). Rapporte son bilan (lignes ✓, ✗, « À faire »).
5. `npm run check:lot` ; corrige jusqu'au vert sans assouplir aucun contrôle ni modifier un fichier protégé pour le faire passer (les garde-fous changés par la mise à jour sont déjà inscrits par l'outil dans `plan/GARDE-FOUS.md` ; toute autre modification d'un fichier protégé y est inscrite par toi). Traite les points « à vérifier » du rapport (usages retirés du socle dans les modules, lignes reportées).
6. Commit `Kit vX → vY`, puis validation des garde-fous :
   - `npm run garde-fous:kit` : tout est identique au kit publié (cas normal, accord simple) → validé et committé, rien à demander ;
   - refusé : montre `npm run garde-fous:resume` et suis sa dernière ligne (accord strict, ou garde-fou différent du kit). Ne valide jamais toi-même, ne propose pas une phrase que l'outil n'affiche pas ;
   - première mise à jour vers la v24.10 ou plus, depuis une version plus ancienne : demande d'abord « Je valide les garde-fous s'ils sont identiques au kit publié, et je fusionnerai sur ton oui ? (oui / non) », car cette façon de faire est nouvelle.
7. Accord simple : `git push -u origin <branche>`, `npm run autorisation:ouvrir -- "Kit vX → vY"`, attends le contrôle « Qualité » (`npm run ci:etat`). Vert : `npm run autorisation:proposer -- fusionner <numéro>`, pose la question, et sur un oui `npm run autorisation:executer -- --accord CODE`. L'utilisateur n'a rien à faire dans GitHub. Accord strict : suis ce qu'affichent les outils.
8. Ligne dans `plan/JOURNAL.md`, puis compte rendu court : ce qui a changé, arbitrages, contrôles, points restants. En cas d'échec impossible à corriger : propose le retour arrière (`git restore . && git clean -fd`) plutôt qu'un contournement.
