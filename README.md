# Kit « Socle » — créer une application métier avec un agent

Ce kit reprend l'architecture de Pilote (une application de suivi de projets déjà en service) pour **n'importe quelle nouvelle application** : code organisé en modules indépendants, **socle déjà codé et testé** (connexion, droits, sauvegardes, administration, Excel), et **trois variantes d'hébergement** au choix :

| Variante | En bref |
|---|---|
| **V1 · Local** | Un fichier HTML dans un dossier partagé, données en JSON lisibles, aucun serveur |
| **V2 · Serveur interne** | Node.js + SQLite sur une machine du réseau ; connexion et droits vérifiés par le serveur |
| **V3 · Cloud Supabase** | PostgreSQL géré, accès de partout ; droits vérifiés par la base, journal par objet |

Ce qui change d'une application à l'autre (hébergement, objectif, fonctionnalités, données, écrans) est défini avec vous au **cadrage** : **express** (3 questions, puis une maquette cliquable à commenter) ou **complet** (3 tours de questions). La variante est recommandée par l'agent d'après vos réponses. La mise en production peut être automatisée, toujours à votre demande (`npm run deployer`).

> **In English.** A starter kit to build business web apps with an AI coding agent (GitHub Copilot or Claude Code). It ships a tested core (sign-in, permissions, backups, admin, Excel import and export), three hosting options (a single HTML file on a shared folder, a Node.js and SQLite server, or Supabase) and a guided workflow: framing, building task by task, design pass and independent review. The kit and its docs are in French. Apache 2.0 licence.

▶️ **Pas à pas pour lancer avec GitHub Copilot : [`MODE-OPERATOIRE.md`](MODE-OPERATOIRE.md)**

📖 **Fonctionnement détaillé : [`docs/GUIDE.md`](docs/GUIDE.md)** (parcours, questions, variantes, construction, reprise, FAQ).

## Démarrer sans terminal (application GitHub Copilot, v24.6)

1. Glissez le zip du kit dans le dossier du projet (ou créez le dépôt avec « Use this template » sur le dépôt modèle du kit).
2. Ouvrez une session GitHub Copilot sur ce dossier (worktree désactivé) et collez le texte de **`PROMPT-DEMARRAGE.txt`** : l'agent dézippe, installe, contrôle, fait le premier commit et l'envoie.
3. Nouvelle session, agent **Cadreur**, écrivez « Bonjour ».

## Démarrer en 3 gestes (poste avec terminal)

1. Dézippez le kit dans un dossier vide ; déposez vos exemples (Excel, blueprints, captures) dans `docs/references/` ; remplissez si possible **`CADRAGE.md`** (cadrage en un seul échange).
2. Double-cliquez sur **`demarrer.cmd`** : il vérifie les 4 prérequis (Node, Git, VS Code, Copilot) et propose d'installer ce qui manque, installe tout, contrôle le socle, fait le premier commit et ouvre VS Code.
3. Dans VS Code : Chat Copilot (Ctrl+Alt+I) → agent **Cadreur** dans la liste des agents (modèle Opus appliqué automatiquement) → écrivez « Bonjour ».

L'agent propose le cadrage express ou complet, installe la variante retenue (et, en express, montre une maquette), écrit la spécification et les tâches, puis affiche le bouton **Lancer la construction** (agent Constructeur, modèle Sonnet). En fin de lot : **Passe de design** (agent Designer, Opus), **Relire le lot**, puis **Continuer la construction**. Pour reprendre plus tard : « Bonjour » dans une nouvelle conversation. Claude Code ou claude.ai/code : « Bonjour », puis « oui ».

## Les 3 commandes (usage avancé)

| Commande | Quand | Ce qui se passe |
|---|---|---|
| `/cadrer-application` | Au début | Cadrage express (3 questions, maquette cliquable, questions « à confirmer ») ou complet (3 tours : vision → détail par module → arbitrages), avec une réponse proposée pour chaque question. Après votre validation, il écrit la spécification, le modèle de données, les règles, les décisions et les tâches. Aucune règle métier n'est codée à ce stade. |
| `/construire-application` | Après le cadrage | L'agent vérifie et adapte le socle précodé puis construit chaque fonctionnalité, **complète**, tâche par tâche, en mode autonome ou avec une pause et un compte rendu à la fin de chaque lot (choisi au cadrage). |
| `/ajouter-fonctionnalite <besoin>` | Plus tard | Mini-cadrage en 2 tours pour un nouveau module, puis construction sans casser l'existant. |

Les commandes fonctionnent dans **GitHub Copilot** (VS Code, mode Agent : `.github/prompts/`) et dans **Claude Code** (`.claude/commands/`). Le texte à coller à la main est dans `PROMPTS.md`.

## Mise en place

1. Créez un dossier vide pour la nouvelle application et dézippez le kit **à sa racine**.
2. Placez vos documents d'exemple (Excel anonymisés, blueprints, captures) dans `docs/references/` ; les fichiers avec des données réelles vont dans `fixtures/prives/` (ignoré par git).
3. Terminal à la racine :
   ```bash
   git init
   npm install
   npx playwright install chromium
   npm run check      # « no dependency violations found » puis « fichier autonome »
   git add -A && git commit -m "Kit socle"
   ```
4. VS Code → Ouvrir le dossier → Chat Copilot en mode **Agent** → nouvelle conversation → `/cadrer-application` suivi, si vous le souhaitez, d'une phrase de description (ex. `/cadrer-application suivi des contrats fournisseurs et de leurs échéances`).
5. Choisissez express ou complet, puis répondez (« OK pour tout sauf 3 : … » suffit). Après le commit « Cadrage », lancez `/construire-application`.

`.vscode/settings.json` contient une liste blanche de commandes que l'agent lance sans confirmation (contrôles, tests, git local) ; tout le reste demande votre accord. Il relève aussi sa limite de requêtes : c'est ce qui permet la construction sans intervention. Ne l'utilisez que dans ce dépôt.

## Ce que garantit le kit

| Garantie | Comment |
|---|---|
| Fonctionnalités complètes, pas partielles | Chaque tâche est une tranche verticale (données + règles + écrans + tests) et doit respecter `docs/socle/DEFINITION_OF_DONE.md` avant d'être cochée |
| Maintenance facile | Monolithe modulaire : un dossier par fonctionnalité, porte d'entrée unique, événements entre modules ; frontières vérifiées à chaque `npm run check` |
| Aucune perte de données | Contrôle de version et rejeu, journal complet, sauvegardes automatiques et restauration ciblée, dans les trois variantes |
| Interface professionnelle | Skills de design intégrés (ui-ux-pro-max, impeccable, motion-design, orchestrés par `interface-socle`), graphiques thémés, animations, fonds animés, vitrine `#/vitrine`, passe de design à chaque lot |
| Hébergement adapté au besoin | 3 variantes vérifiées avec le même socle ; les modules ne dépendent que du dépôt du socle, on peut donc changer de variante plus tard |
| Mise en production sûre | Déploiement à la demande (choix D5) : version commitée, tous les contrôles, version précédente gardée, retour arrière ; jamais lancé par l'agent |
| Responsabilité (RSE) | RGPD, accessibilité et écoconception préparés dès le cadrage (D6, D7) ; sobriété de chaque écran mesurée à chaque fin de lot (taille du DOM, requêtes, poids, avec budgets) ; mode sobre au choix ; fiche RSE générée `docs/conformite/FICHE-RSE.md` ; rapport qualité à chaque fin de lot et, en option (D8), écran Administration › Qualité (radar des 8 domaines, préconisations, empreinte carbone) |
| Reprise facile | `plan/PROGRESS.md` : relancer la même commande reprend à la première tâche non cochée |
| Démonstration sans dossier | `dist/<appFile>#/demo` |

## Contenu

| Élément | Rôle |
|---|---|
| `.github/copilot-instructions.md`, `AGENTS.md` | Règles permanentes de l'agent (deux phases, protocole, conventions) |
| `.github/prompts/`, `.claude/commands/` | Les 3 commandes |
| `.github/instructions/` | Règles ciblées par type de fichier |
| `docs/GUIDE.md` | Guide de fonctionnement du kit |
| `docs/socle/` | Architecture, variantes, stack, interface, catalogue des vues, Excel, définition de « terminé » |
| `variantes/`, `tools/appliquer-variante.mjs` | Le socle précodé commun, les 3 variantes d'hébergement et le script qui installe celle choisie (le dossier est supprimé ensuite) |
| `docs/cadrage/` | Méthode du cadrage (express ou complet), réponses consignées |
| `docs/templates/` | Gabarits de SPEC, modèle de données, règles, décisions, Excel, tâche, module, plan |
| `plan/socle/` | Tâches du socle ; avec le socle précodé, S01–S09 deviennent des vérifications ; S03–S06 et S10 sont propres à la variante |
| `package.json`, `src/`, `tests/`… | Squelette vérifié avec chacune des 3 variantes : typecheck, frontières, tests, build et E2E passent |

## Licence

Le kit est publié sous licence **Apache 2.0** (`LICENSE`) ; les travaux de tiers qu'il contient sont listés dans `NOTICE`. Une application construite avec le kit garde ces deux fichiers pour la partie qui vient du kit. Le code que vous écrivez pour votre application reste à vous, sous la licence de votre choix.

Pour signaler un problème, proposer une amélioration ou une faille de sécurité : voir `CONTRIBUTING.md` et `SECURITY.md` dans le dépôt du kit.
