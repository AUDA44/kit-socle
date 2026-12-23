# Mise à jour vers la v24.6 — installer le kit depuis une session GitHub Copilot

Retour du terrain : à l'installation de la v24.5 sous Windows, la personne a dû contourner neuf problèmes à la main (dépôt imbriqué, verrou refusé, commit impossible, faux « secret trouvé »…). La v24.6 rend l'installation possible depuis une session GitHub Copilot, sans terminal : on dépose le zip dans le dossier, on colle un prompt, l'agent fait le reste. Aucun garde-fou n'est affaibli.

| # | Problème rencontré | Correction |
|---|---|---|
| 1 | Zip dézippé dans un sous-dossier : `git init` y créait un dépôt imbriqué | `demarrer` cherche le dépôt git au-dessus ; un kit dans un sous-dossier est remonté à la racine (les fichiers créés par GitHub, README, .gitignore, LICENSE, sont remplacés) ; refus clair si un autre fichier serait écrasé, si la racine a déjà un kit ou si le kit est trop profond. Jamais de dépôt imbriqué |
| 2 | Premier commit refusé : « le verrou ne se modifie que par garde-fous:valider » | Le commit d'installation passe quand le verrou est nouveau dans le dépôt **et** identique, octet pour octet, à celui du zip du kit rangé dans `.kit/`. Toute autre modification du verrou reste réservée à la validation humaine |
| 3 | Le commit de `garde-fous:valider` échouait | Conséquence du point 4 (même hook) |
| 4 | « La ligne de commande est trop longue » sous Windows, affiché comme « un secret potentiel est présent » | Le hook appelle `tools/pre-commit.mjs` : les fichiers sont passés aux outils par paquets (sous 8 000 caractères), chaque outil est lancé par node sans shell, et le message distingue « outil en panne, pas une détection » de « secret trouvé ». Même chose pour eslint et prettier. Testé sur un commit de 1 000 fichiers |
| 5 | Premier commit laissé à l'utilisateur | `node tools/demarrer.mjs --agent --envoyer` fait le premier commit et l'envoie (prompt `PROMPT-DEMARRAGE.txt`) |
| 6 | Sort du zip non tranché | Rangé dans `.kit/` et versionné : il sert de référence aux mises à jour et au résumé des garde-fous |
| 7 | Copilot annoncé « absent » ; avertissement DEP0190 | Copilot Chat est intégré à VS Code 1.106 et plus : plus signalé absent ; lancé par un agent, seuls Node et Git sont contrôlés. Plus aucun `shell: true` : npm et npx passent par leur script JavaScript, chemins avec espaces compris |
| 8 | Questions dans le terminal (nom, e-mail git) | Lancé par un agent : aucune question. L'agent demande le nom et l'e-mail dans le chat et les règle pour ce dépôt seulement |
| 9 | Worktree sans `node_modules` : faux « secret trouvé » | Les outils du dossier principal sont repris s'ils sont à la même version (`package-lock.json` identique) ; sinon « outils de contrôle absents : lancez npm ci ». Consigne ajoutée à `AGENTS.md` |
| 11 | GitHub Actions désactivé par l'organisation : contrôle « Qualité » en échec permanent | `npm run ci:etat` distingue « non exécuté » (Actions désactivé ou restreint, démarrage refusé, forfait épuisé) de « en échec » ; le skill `tests-et-preuves` (section 7) interdit de « réparer » un échec qui n'en est pas un ; `garde-fous:github` refuse tout de suite et propose le chat ou le terminal ; documenté dans le mode opératoire |
| 10 | 15 vulnérabilités modérées signalées par `npm ci` | typescript-eslint 8.76.0, `npm audit fix` sans changement majeur (semver), versions forcées de minimatch (Stryker) et glob (archiver, sous exceljs). `npm audit` : 0 vulnérabilité. Excel (lecture et écriture) et le chargement de Stryker vérifiés |

## Le nouveau parcours (application GitHub Copilot)

1. Créer un dossier et y glisser le zip (ou créer le dépôt avec « Use this template »).
2. Nouvelle session sur ce dossier : Computer, worktree désactivé, agent par défaut.
3. Coller le texte de `PROMPT-DEMARRAGE.txt` (aussi dans la page de la version sur GitHub). Approuver les commandes ; donner nom et e-mail si l'agent les demande.
4. Nouvelle session : « + › Agent › Cadreur », « Bonjour ».

## À faire à la mise à jour (v24.6)

1. Valider les garde-fous (outils, hook, prompts et dépendances changent) : par GitHub ou dans le chat.
2. La mise à jour lance `npm install` (dépendances changées), qui remet le hook à jour.
3. Rien d'autre : le parcours d'une application existante ne change pas.
