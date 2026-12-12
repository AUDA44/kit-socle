---
model: opus
description: Mise à jour de l'application vers une nouvelle version du kit : simulation, arbitrages, application, contrôles.
---

Mets à jour l'application vers la nouvelle version du kit, sans perdre son travail.

Précision éventuelle : $ARGUMENTS

1. Lis `docs/socle/MISE-A-JOUR-KIT.md` en entier, puis la note de la nouvelle version (`docs/socle/MISE-A-JOUR-vXX.md`, dans le zip de `.kit/arrivee/`).
2. Prérequis : un seul zip dans `.kit/arrivee/` (ou, s'il est vide, un seul `kit-socle-application-vXX.zip` à la racine), dépôt commité, `npm run garde-fous` vert. Sans `.kit/manifeste.json` : rattrapage (§ 4 de la procédure) ; s'il manque le zip de la version d'origine, demande-le et arrête-toi.
3. **Simulation** : `npm run kit:mettre-a-jour`. Présente le rapport en un tableau (versions, nombre de fichiers ajoutés, remplacés, fusionnés, supprimés, conflits, dépendances, adaptations). Pour chaque conflit, montre la différence et propose **A** garder la version de l'application · **B** prendre celle du kit · **C** fusion à la main (ta recommandation en premier). Attends la réponse.
4. Sur accord : `npm run kit:mettre-a-jour -- --appliquer` avec les `--garder` / `--prendre` choisis ; pour C, fusionne à partir de `.kit/conflits/<chemin>.fusion`, puis supprime `.kit/conflits/`. L'outil enchaîne seul `npm install` et l'installation du navigateur de test quand il le faut, et liste les nouvelles migrations V3 : propose à l'utilisateur de les appliquer avec `--migrer` (elles touchent la vraie base). Rapporte son bilan (lignes ✓, ✗, « À faire »).
5. `npm run check:lot` ; corrige jusqu'au vert sans assouplir aucun contrôle ni modifier un fichier protégé pour le faire passer (les garde-fous changés par la mise à jour sont déjà inscrits par l'outil dans `plan/GARDE-FOUS.md` ; toute autre modification d'un fichier protégé y est inscrite par toi). Traite les points « à vérifier » du rapport (usages retirés du socle dans les modules, lignes reportées).
6. Validation des garde-fous (v24.4), **sans jamais la lancer toi-même** :
   - montre le résumé : `npm run garde-fous:resume` (demandes identiques au kit, différentes avec leur diff, sensibles à part) ;
   - termine ton message par (CODE : le code à 6 caractères affiché par le résumé, recopié tel quel) : « Pour valider, envoie ce seul message : **je valide les garde-fous CODE : Mise à jour du kit vX → vY**. Ou je lance la validation sur GitHub ? Tu n'auras qu'à fusionner. » Si les garde-fous changent ensuite, le code change et l'ancien est refusé : remontre le résumé ;
   - si l'utilisateur écrit la phrase, le hook te l'annonce (« Validation par l'utilisateur captée ») : lance aussitôt `npm run garde-fous:confirmer`, sans rien modifier avant ; sans ce message du hook, ne lance rien ;
   - s'il choisit GitHub : `npm run garde-fous:github -- "Mise à jour du kit vX → vY"`, puis donne-lui le lien de la demande de fusion ; **ne la fusionne jamais** ;
   - en dernier recours : `npm run garde-fous:valider "…"` au terminal ou dans un Codespace, par lui.
7. Ligne dans `plan/JOURNAL.md`, commit `Kit vX → vY`, puis compte rendu court : ce qui a changé, arbitrages, contrôles, points restants. En cas d'échec impossible à corriger : propose le retour arrière (`git restore . && git clean -fd`) plutôt qu'un contournement.
