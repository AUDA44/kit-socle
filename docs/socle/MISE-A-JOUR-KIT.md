# Mettre à jour une application quand le kit évolue

> Procédure de référence pour l'humain et pour l'agent (commande `/mettre-a-jour-kit`). **Compatibilité garantie pour une application installée avec la v12.2 ou une version plus récente** (essai de bout en bout de chaque version livrée à chaque livraison du kit) ; en dessous, l'outil refuse : repartir d'un kit neuf et y reporter modules, `docs/` et `plan/`. Une application installée avant la v16 passe d'abord par le rattrapage (§ 4).

## 1. Principe

Chaque application garde dans `.kit/` le **manifeste** (`.kit/manifeste.json` : version du kit, variante, modules optionnels, historique des mises à jour) et le **zip de la version installée**. Pour passer à une nouvelle version, l'outil prépare les deux versions du kit avec la même variante et les mêmes modules, puis compare chaque fichier :

| Cas | Ce que fait l'outil |
|---|---|
| Fichier du kit jamais retouché par l'application | Remplacé par la nouvelle version |
| Fichier du kit retouché par l'application, et aussi changé par le kit | Fusion à 3 versions (ancienne, application, nouvelle) ; si elle échoue : **conflit à arbitrer** |
| Fichier ajouté par le nouveau kit | Ajouté |
| Fichier retiré par le nouveau kit | Supprimé s'il n'a pas été retouché, sinon gardé et signalé |
| `package.json`, `config/modeles.json` | Fusion champ par champ : les choix de l'application gagnent (nom, dépendances ajoutées, seuils, modèles) |
| Fichiers de l'application (`CADRAGE.md`, `README.md`, `LICENSE`, `NOTICE`, `docs/SPEC.md`, `docs/DECISIONS.md`, `docs/references/`, `docs/cadrage/REPONSES.md`, `plan/PROGRESS.md`, `plan/JOURNAL.md`, `plan/tasks/`, `plan/relectures/`…) et fichiers générés | **Jamais touchés** |

Après l'application : adaptations des versions franchies (`tools/migrations/<version>.mjs`, par exemple renommage des rôles en v13), régénération des documents de conformité, nouveau manifeste, rapport dans `plan/mises-a-jour/`.

Règle de construction qui rend tout cela fiable : **ne pas retoucher les fichiers du socle sans nécessité**. Une retouche reste possible (elle est fusionnée à la mise à jour), mais elle est notée dans `docs/DECISIONS.md` avec sa raison.

## 2. Déroulé

| N° | Qui | Action |
|---|---|---|
| 1 | Humain | Déposer le zip de la nouvelle version dans `.kit/arrivee/` (un seul zip ; dossier ignoré par git), sur le poste ou par « Add file › Upload files » sur GitHub. Depuis la v22.3, un seul `kit-socle-application-vXX.zip` posé à la racine convient aussi |
| 2 | Humain | Dans le chat : « mets à jour le kit » (ou `/mettre-a-jour-kit`) |
| 3 | Agent | Vérifie : dépôt commité, garde-fous verts (`npm run garde-fous`), manifeste présent |
| 4 | Agent | **Simulation** : `npm run kit:mettre-a-jour` (rien n'est écrit) ; présente le rapport : versions, fichiers ajoutés, remplacés, fusionnés, conflits, dépendances, adaptations |
| 5 | Humain | Arbitre chaque conflit : **A** garder la version de l'application · **B** prendre celle du kit · **C** fusion à la main ; puis donne son accord |
| 6 | Agent | `npm run kit:mettre-a-jour -- --appliquer` (avec `--garder <chemin>` / `--prendre <chemin>` selon les arbitrages) ; l'outil enchaîne seul `npm install` (dépendances changées) et `npx playwright install chromium` (Playwright changé), et liste les nouvelles migrations V3, appliquées seulement avec `--migrer` (`--sans-installer` pour ne rien installer) |
| 7 | Agent | Les garde-fous changés par la mise à jour sont inscrits par l'outil dans `plan/GARDE-FOUS.md` (demandes en attente) : `npm run check:lot`, corrections jusqu'au vert (sans assouplir un contrôle), commit `Kit vX → vY` et envoi (accord de l'utilisateur) |
| 8 | Humain | Relit le résumé des demandes (`npm run garde-fous:resume`, montré par l'agent) et valide les garde-fous, au choix (v24.4) : en écrivant dans le chat « je valide les garde-fous CODE : Mise à jour du kit vX → vY » (Claude Code, claude.ai : la phrase est captée par un hook avant l'agent, qui lance ensuite `npm run garde-fous:confirmer`) ; en fusionnant la demande de fusion ouverte par le workflow « Valider les garde-fous » (`npm run garde-fous:github`, téléphone compris) ; ou au terminal : `npm run garde-fous:valider "…"`

Retour arrière à tout moment avant le commit : `git restore . && git clean -fd` (le dépôt était propre au départ).

## 3. Commandes

| Commande | Rôle |
|---|---|
| `npm run kit:mettre-a-jour` | Simulation avec le zip de `.kit/arrivee/` |
| `npm run kit:mettre-a-jour -- <chemin du zip>` | Même chose avec un zip placé ailleurs |
| `-- --appliquer` | Écrit les changements |
| `-- --garder <chemin>` / `-- --prendre <chemin>` | Arbitrage d'un fichier en conflit (répétable) |
| `-- --ancien <zip>` | Zip de la version installée, s'il n'est plus dans `.kit/` |
| `-- --rattrapage <zip d'origine>` | Crée le manifeste d'une application installée avant la v16 (§ 4) |
| `-- --forcer` | Passe outre les prérequis (déconseillé) |

## 4. Application installée avant la v16 (rattrapage, une seule fois)

L'application n'a ni manifeste ni outil de mise à jour. Il faut le **zip de la version d'origine** (v12.2 au minimum) (par exemple `kit-socle-application-v12.2.zip`) en plus du nouveau zip.

1. Déposer le nouveau zip dans `.kit/arrivee/`, et le zip d'origine dans `.kit/`, sous son nom d'origine (`kit-socle-application-v12.2.zip` : la version est lue dans le nom).
2. Extraire `tools/mettre-a-jour-kit.mjs` du nouveau zip dans un dossier **hors du projet** (par exemple un dossier temporaire) : l'outil n'a besoin que de Node. Pas dans le projet : les garde-fous refusent tout script non protégé qui cite leurs mécanismes, ce qui est le cas de cet outil tant qu'il n'est pas installé.
3. Depuis la racine du projet : `node <dossier>/mettre-a-jour-kit.mjs --rattrapage .kit/kit-socle-application-v12.2.zip` : crée `.kit/manifeste.json` (version, variante lue dans `package.json`, modules optionnels installés), qui désigne ce zip comme référence.
4. Commit du manifeste et du zip d'origine, puis déroulé normal (§ 2) avec `node <dossier>/mettre-a-jour-kit.mjs` à la place de `npm run kit:mettre-a-jour` : après l'application, la commande npm existe dans le projet.

## 5. Bon à savoir

- Application mise à jour à la main une partie du temps (fichiers d'une version plus récente copiés un à un) : prendre comme version d'origine celle de l'**installation** ; les fichiers déjà copiés se fusionnent sans conflit avec la nouvelle version.
- Une application qui a remplacé un choix du socle (par exemple ses propres rôles à la place des rôles génériques de la v13) aura des conflits sur ce sujet : c'est un arbitrage métier, à faire avec l'utilisateur.

- Les adaptations automatiques (migrations) écrivent dans le rapport ce qu'elles ont changé et ce qui reste à vérifier à la main (par exemple un usage retiré du socle dans un module).
- Les conflits sont écrits dans `.kit/conflits/` (`<chemin>.kit` : version du kit ; `<chemin>.fusion` : fusion avec marques `<<<<<<<` / `>>>>>>>`). Supprimer le dossier une fois les arbitrages faits.
- Le zip de la version installée (environ 2 Mo) reste dans `.kit/` : c'est la référence de la prochaine mise à jour. Ne pas le supprimer.
- La note de chaque version (`docs/socle/MISE-A-JOUR-vXX.md`) décrit ce qui change et les vérifications propres à cette version.
