# Mise à jour vers la v24.9 — autoriser une action, une fois

L'agent ne pouvait ni ouvrir ni fusionner une demande de fusion : il fallait aller cliquer sur GitHub. Vous pouvez maintenant l'autoriser à faire **une action précise**, par une phrase dans le chat.

## Comment ça marche

1. L'agent lance `npm run autorisation:proposer` et vous montre l'action, sa cible, son effet et un code.
2. Vous envoyez la phrase affichée, seule dans le message : « j'autorise 3F9A2C : fusionner la demande 35 ».
3. Un hook capte votre message avant l'agent, vérifie le code **et** que les mots désignent bien cette action, puis crée le ticket.
4. `npm run autorisation:executer` revérifie tout et agit. Le ticket sert une fois, pendant 30 minutes, même si l'action est refusée.

| Action | Vérifié à la proposition, puis juste avant d'agir |
|---|---|
| Ouvrir une demande | Branche déjà envoyée, commit exact, pas de demande déjà ouverte, texte montré en entier et sans secret |
| Fermer une demande | Demande ouverte, commit exact |
| Fusionner | Commit exact, « Qualité » vert et complet pour le résultat exact de la fusion, garde-fous validés, aucun conflit, aucun contrôle modifié par la demande |
| Annuler une fusion | Une nouvelle demande est préparée et ouverte. Rien n'est annulé avant sa fusion |
| Modifier un fichier protégé | Diff exact montré. Il reste ensuite à valider les garde-fous |

**Jamais par cette voie** : une demande `garde-fous/…`, une demande qui change un contrôle, un outil, un workflow ou la référence des garde-fous (vous la fusionnez vous-même sur GitHub), la modification de `tools/`, `scripts/`, `.claude/` ou des workflows, un push forcé, la réécriture de l'historique, `--no-verify`, un secret, un déploiement.

Chaque autorisation utilisée est inscrite dans `plan/AUTORISATIONS.md` et en commentaire sur la demande. Annuler une fusion n'efface jamais ce journal.

## Autres changements

| Sujet | Changement |
|---|---|
| Outils GitHub branchés à la session (MCP) | Lecture permise, écriture bloquée : ils échappaient aux règles du terminal |
| Validation des garde-fous dans le chat | Le ticket est rangé hors du projet : posé dans une copie du dépôt, il ne vaut plus rien |
| `gh pr create`, `close`, `edit`… dans Claude Code | Bloqués : passer par l'autorisation ponctuelle |
| Réglages qui passeraient avant ceux du kit | `.npmrc`, `vitest.config.*`, `vite.config.js`… : leur ajout se voit et se valide comme tout garde-fou |
| Mise à jour du kit | Un bloc ajouté à l'identique par l'application et par le kit n'est plus recopié deux fois |
| Garde-fous changés par une mise à jour | Tous inscrits, même sur une machine chargée : les dernières lignes d'une longue liste pouvaient manquer |
| Terminal Git Bash sous Windows | Les chemins écrits `/c/…` suivent les mêmes règles que `C:/…` : une écriture protégée passait sous cette forme |
| Captures de référence absentes | Toutes créées en un seul passage du contrôle GitHub, qui échoue ensuite en les listant ; il fallait un passage par écran |
| Dépendance de développement | `postcss-selector-parser` 6.1.6 (faille de gravité moyenne) |

## À faire à la mise à jour

1. Valider les garde-fous (hook, réglages de l'agent et outils changent).
2. Si l'application a son propre `.npmrc` (registre d'entreprise, par exemple) ou un autre de ces réglages : l'inscrire dans `plan/GARDE-FOUS.md` avec sa raison, avant la validation.
3. **Ouvrir une nouvelle session** sur le dépôt : les réglages du hook sont lus au démarrage.
4. `npm run check:lot`, puis ouvrir la demande de fusion.

## Limites

- GitHub Copilot : la phrase ne peut pas être captée. L'agent donne le lien, vous cliquez.
- GitHub Actions coupé : aucune fusion par cette voie, faute de preuve. Vous fusionnez sur GitHub si vous le décidez.
- Comme pour les garde-fous, le mécanisme arrête les erreurs et les consignes piégées, pas un agent qui écrirait exprès un script pour le contourner.
