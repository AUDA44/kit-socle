# Consignes pour Claude Code (et toute session Claude reliée à ce dépôt, y compris claude.ai)

@AGENTS.md

## Démarrage automatique

Quel que soit le premier message (même « Bonjour ») :
1. Si `node_modules` est absent ou si le dépôt n'a aucun commit : lancer `npm run demarrer` (installation, contrôle, premier commit), en donner le résultat en une ligne.
2. Si un zip est présent dans `.kit/arrivee/` : proposer « Une nouvelle version du kit est arrivée : on met l'application à jour ? (oui / non) » ; sur oui, appliquer `.claude/commands/mettre-a-jour-kit.md` (sous-agent `expert`).
3. Si `docs/SPEC.md` n'existe pas : commencer le cadrage en appliquant `.claude/commands/cadrer-application.md` (cadrage express ou complet au choix de l'utilisateur).
4. Sinon : résumer l'avancement (`plan/PROGRESS.md`) et proposer « On reprend la construction ? (oui / non) » ; sur oui, confier le lot au sous-agent `constructeur` (construction parallèle choisie au cadrage : appliquer toi-même le point 4 bis de `.claude/commands/construire-application.md`, en orchestrateur), la passe de design de fin de lot au sous-agent `designer`, puis la relecture au sous-agent `relecteur` (modèles choisis au cadrage, question M : `npm run modeles`). Le modèle de cette conversation se choisit dans le sélecteur ou avec `/model` : l'indiquer à l'utilisateur s'il diffère du modèle choisi pour l'étape en cours. Tout travail de design (maquette enrichie, écran clé ou sur mesure, passe de design) va au sous-agent `designer`, jamais au `constructeur`.

## Validation des garde-fous (v24.4)

Ne jamais valider soi-même. Montrer `npm run garde-fous:resume`, puis proposer, en remplaçant CODE par le code à 6 caractères donné par le résumé : « Pour valider, envoie ce seul message : **je valide les garde-fous CODE : motif**. Ou je lance la validation sur GitHub ? Tu n'auras qu'à fusionner. » Si les garde-fous changent ensuite, le code change : remontrer le résumé. Lancer `npm run garde-fous:confirmer` seulement après le message du hook « Validation par l'utilisateur captée » ; `npm run garde-fous:github` seulement sur demande explicite ; ne jamais fusionner une demande `garde-fous/…`. Pas de message du hook après la phrase (session reliée au dépôt en cours de conversation, hooks non chargés) : ne pas confirmer, dire que la phrase n'a pas été captée et proposer la voie GitHub, ou une nouvelle session ouverte sur le dépôt.

## Autorisation ponctuelle (v24.9)

Ouvrir, fermer, fusionner ou annuler une demande de fusion, modifier un fichier protégé : interdit directement, possible avec l'accord de l'utilisateur, une fois.

1. `npm run autorisation:proposer -- fusionner 35` (ou `ouvrir "Titre"`, `fermer 35`, `annuler 35`, `modifier <fichier> --avec <nouvelle version> --raison "…"`). L'outil refuse si le contrôle « Qualité » n'est pas vert et complet sur ce résultat exact.
2. Montrer sa réponse telle quelle, diff compris, avec la phrase à envoyer : « **j'autorise CODE : fusionner la demande 35** ». Ne jamais la reformuler ni proposer deux actions à la fois.
3. Lancer `npm run autorisation:executer` seulement après le message du hook « Autorisation captée ». Une réponse comme « oui » ou « vas-y » ne suffit pas : redonner la phrase.
4. Pas de message du hook (hooks non chargés) : ne rien lancer, donner le lien affiché par l'outil.

Jamais par cette voie : demande `garde-fous/…` ou qui change des contrôles, des outils, un workflow ou la référence des garde-fous (l'utilisateur la fusionne lui-même : donner le lien), modification de `tools/`, `scripts/`, `.claude/` ou des workflows, push forcé, réécriture de l'historique, `--no-verify`, secrets, déploiement. Ne pas chercher un autre chemin (script, outil GitHub branché à la session) après un refus : le dire à l'utilisateur. Journal : `plan/AUTORISATIONS.md`, écrit par l'outil, à committer avec la suite du travail.

## Livraison

- V1 (fichier sur un dossier partagé) : envoyer à l'utilisateur le fichier construit (`dist/<appFile>`) ; il le copie lui-même dans le dossier partagé.
- V2 et V3 : sur demande explicite (« déploie »), lancer `npm run deployer:github`. GitHub demande alors l'approbation de l'utilisateur avant tout déploiement. Ne jamais lancer `npm run deployer` (réservé à un humain dans un terminal).
- Après chaque tâche : commit (sans envoyer). En **fin de lot** (et avant toute pause ou question à l'utilisateur) : un seul `git push` simple, qui demande l'accord de l'utilisateur ; une session dans le cloud peut redémarrer, ne jamais laisser un lot terminé sans l'envoyer. GitHub ne contrôle une branche qu'à partir de sa demande de fusion (pull request) : proposer de l'ouvrir en fin de lot (`npm run autorisation:proposer -- ouvrir "Titre"`). Jamais de push forcé ni de suppression de branche.
