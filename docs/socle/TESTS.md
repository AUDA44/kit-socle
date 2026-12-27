# Quel contrôle, à quel moment

Règle commune à toute application construite avec le kit et à tous les agents (Copilot, Claude Code, claude.ai). Objectif : tout vérifier, une seule fois, au moment où cela sert. Elle ne retire aucun test ; elle évite de relancer ce qui vient d'être prouvé.

| Moment | Commande | Ce qui tourne |
|---|---|---|
| Après avoir modifié un `.ts` ou `.tsx` | `npm run typecheck` (automatique avec Claude Code) | Typage seul |
| Fin de tâche, avant le commit | `npm run check:tache` | L'outil choisit : **rapide** (typage, frontières, tests liés, puis les parcours `tests/e2e/*.spec.ts` modifiés) ou **complet** (zone sensible : droits, données, socle, outils, dépendances ; plus de 20 fichiers ; 5 commits ; doute) |
| Écran modifié, parcours de test inchangé, contrôle rapide | `npm run e2e` | Les parcours dans le navigateur |
| Fin de lot | `npm run check:lot` | Tout, l'accueil dans les thèmes principaux (dans chaque thème si un thème change). **Une fois par version du code** : relancé sur le même code dans les 24 h, il reprend le résultat et ne refait que les contrôles de quelques secondes. Un contrôle rouge, un fichier livré ou un réglage du poste modifié : tout est refait |
| Relecture du lot | `npm run ci:etat`, puis `npm run check:lot` | Reprend le résultat du lot si rien n'a changé (« ce code n'a pas encore été contrôlé par GitHub » ou « pas encore de demande de fusion » est normal : l'envoi vient après). « Non exécuté » (Actions coupé, budget épuisé) ou état illisible : `npm run check:lot -- --forcer`, car aucune autre machine ne contrôlera |
| Envoi sur GitHub | un seul `git push`, en fin de lot, garde-fous validés, puis la demande de fusion | Contrôle entier sur une machine neuve, captures en premier, chaque thème : à la **demande de fusion** et à l'envoi sur `main`. Une branche sans demande de fusion n'est pas contrôlée. Une fusion dont les fichiers viennent de passer au vert n'est pas recontrôlée |
| Déploiement | `npm run deployer` (humain) | Toujours le contrôle entier |
| À la demande | `npm run perf`, `npm run mutation` | Durées et solidité des tests, selon le choix D4 du cadrage |

## À ne pas faire

- Lancer `check:lot` après chaque tâche, ou `check:all` « pour être sûr » : `check:tache` choisit, en cas de doute il prend le complet.
- Relancer un contrôle rouge sans avoir rien corrigé.
- Envoyer sur GitHub pour voir si cela passe, ou avec des garde-fous en attente (le hook d'envoi prévient).
- Écrire ou modifier les notes de `node_modules/.cache/kit-socle/` : elles appartiennent aux outils.
- Mettre une mesure de durée au milieu d'autres tests. Dans le navigateur, elle va dans `tests/e2e/perf/` (`npm run perf`, lancé seul). Pour un calcul, elle a son propre fichier `<sujet>.performance.test.ts`.
- Relever une limite de durée pour passer au vert : chercher d'abord ce qui est lent.

## Fusionner sur un contrôle vert

`npm run autorisation:proposer -- fusionner <numéro>` (v24.9 ; en accord simple, un « oui » suffit ensuite) ne propose une fusion que si « Qualité » est vert **et complet** pour le résultat exact de la fusion, depuis moins de 3 jours. Le même contrôle est refait juste avant de fusionner.

- « main a changé depuis le contrôle » : intégrer `main` dans la branche, l'envoyer, attendre le vert. Avec plusieurs demandes prêtes, les fusionner une par une.
- Une demande qui change un contrôle, un outil de `tools/` ou `scripts/`, un workflow ou la référence des garde-fous pourrait fabriquer son propre vert : elle n'est fusionnée par l'agent que si c'est une mise à jour identique au kit publié, vérifiée fichier par fichier (accord simple, v24.10). Sinon, l'utilisateur la fusionne lui-même.
- « aucun contrôle » : GitHub Actions est coupé ou n'a pas démarré. `check:lot` en local ne remplace pas cette preuve ici : l'utilisateur fusionne lui-même s'il le décide.
- Ne jamais relancer un contrôle dans le seul but d'obtenir un vert : lire d'abord l'échec.

## Mesures de durée

Un fichier de test qui compare une durée à une limite est reconnu tout seul, à son nom (`performance.test.ts`, `<sujet>.performance.test.ts`) ou à son contenu (`performance.now` et `toBeLessThan`). Il passe après tous les autres tests, un fichier à la fois : la mesure ne dépend plus de ce qui tourne à côté. `node tools/tests-de-duree.mjs --liste` donne la liste.

## Captures

Les références Linux se créent et se comparent **sur GitHub seulement** : ailleurs, le texte est rendu autrement. Sous Linux (session cloud), `check:lot` saute donc les captures ; Windows et Mac comparent leur propre série. Si GitHub Actions ne tourne pas, le dire à l'utilisateur : les captures Linux ne sont contrôlées par personne.

## Vitesse

Les tests unitaires et les navigateurs utilisent au moins deux cœurs. Un test qui ne passe qu'avec `KIT_COEURS=1` dépend d'un autre test ou d'une durée : c'est un défaut du test, à corriger (skill `diagnostic`), pas un réglage à garder.
