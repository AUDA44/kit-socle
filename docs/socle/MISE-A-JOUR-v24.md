# Mise à jour vers la v24 — relecture renforcée

La v24 fait remonter les erreurs plus tôt : pendant la tâche pour les types, et en fin de lot pour les pannes qui passent inaperçues.

## Typecheck après chaque modification (Claude Code)

- Nouveau hook `tools/verifier-types.mjs`, déclaré dans `.claude/settings.json` (« PostToolUse ») : après chaque modification d'un fichier `.ts` ou `.tsx`, il lance le typecheck incrémental (environ 3 s) et renvoie à l'agent les erreurs du fichier touché, plus le nombre d'erreurs ailleurs.
- Il ne bloque jamais : le fichier est déjà écrit, l'agent corrige aussitôt au lieu de découvrir l'erreur au contrôle de la tâche.
- Il se tait si `node_modules` est absent (worktree pas encore installé), s'il dépasse 30 s, ou si `KIT_VERIF_TYPES=0`.
- En construction parallèle (v17), il vérifie le worktree du Constructeur, pas le projet principal.
- GitHub Copilot n'a pas de hook : la consigne équivalente (« `npm run typecheck` après une modification de code ») est dans `.github/copilot-instructions.md`.

## Correctif de sécurité : hooks atteints par un lien symbolique

Avant la v24, un outil lancé par un chemin qui passe par un lien symbolique, une jonction ou un lecteur « subst » (ou `/tmp` sur macOS) ne s'exécutait pas, sans rien dire. Pour le hook `garde-claude`, cela voulait dire qu'aucune commande n'était bloquée (`git push --force` compris). Les outils comparent désormais les chemins réels (`tools/principal.mjs`) : `garde-claude`, `verifier-types`, `verification-tache`, `conformite` et `fusion-taches`. Un test le prouve pour les deux hooks.

## Grille de relecture : G14 et G15

| Axe | Ce que le Relecteur cherche |
|---|---|
| G14 · Erreurs silencieuses | `catch` vide ou réduit à un `console`, échec transformé en valeur par défaut trompeuse, promesse non attendue, `safeParse` ignoré, échec d'enregistrement sans message à l'écran. Méthode : skill `tests-et-preuves` § 6 |
| G15 · React et typage | Dépendances des hooks, effets inutiles, nettoyage des abonnements, clés de liste stables, `as` et `!` qui masquent un doute, états impossibles exclus par le type |

Les agents et commandes du Relecteur (Claude Code et Copilot) passent désormais la grille G1 à G15. Les rapports de relecture déjà écrits restent valables.

Inspiration : agents `silent-failure-hunter`, `react-reviewer`, `type-design-analyzer` et hook « TypeScript check » du projet Everything Claude Code (Affaan Mustafa, licence MIT). Aucun code n'en est repris.

## À faire à la mise à jour

Rien de particulier : `.claude/settings.json`, les agents et la grille changent (garde-fous à valider comme d'habitude). Si l'application a retouché `.claude/settings.json`, la mise à jour fusionne les deux versions ; en cas de conflit, garder les règles de l'application et ajouter le bloc « PostToolUse » du kit.

## v24.1 — leçons du terrain et affichage mobile

Quatre leçons remontées d'une application, et un contrôle mobile qui manquait.

| Changement | Effet |
|---|---|
| **Couverture mesurée une seule fois** : `check:lot` lance le contrôle complet avec `--couverture` (variable `KIT_COUVERTURE=1`, lue par `vite.config.ts`) ; l'étape `npm run couverture` séparée disparaît de `check:lot`. Si la mesure n'est pas produite (configuration sans la variable), `check:lot` échoue au lieu de passer sans seuil | ≈ 7 min de moins par `check:lot` sur GitHub (les tests unitaires ne tournent plus deux fois). Seuil (90 %) inchangé. La couverture compte maintenant tous les tests, comme `npm run couverture` (même chiffre partout) |
| **Workflow Qualité** : les branches de Dependabot ne sont contrôlées que par leur pull request ; le push et la pull request d'une même branche partagent un groupe (`concurrency`) : le passage obsolète est annulé ; lancement à la main possible (`workflow_dispatch`) | Plus de double passage (≈ 30 min) pour chaque pull request ; toute branche poussée reste contrôlée |
| **Captures Linux créées seulement par la CI** : règle dans le skill `tests-et-preuves` ; `kit:cloner` ne lance plus `captures:maj` sous Linux et ne committe jamais de `*-linux.png` | Plus de captures fausses venues d'une session cloud |
| **Test mobile de fin de lot** (`tests/e2e/lot/mobile.lot.spec.ts`, dans `e2e:lot`) : écrans sans paramètre à 320 px, en mouvement réduit. Bloquant : page qui défile horizontalement, texte qui sort de sa boîte ou de l'écran. Signalé : cibles tactiles trop serrées (WCAG 2.5.8). Une page témoin prouve que le contrôle voit les vrais débordements. Rapport `reports/mobile.json` | Les défauts mobiles sont trouvés en fin de lot, pas par l'utilisateur sur son téléphone |
| **Socle** : marges de page réduites sur petit écran (`px-4`, `sm:px-8`) ; `Banner` dont le bouton passe à la ligne au lieu d'écraser le texte ; `KpiCard` dont la valeur s'adapte et passe à la ligne ; grilles de l'écran Projets qui rétrécissent ; liste déroulante de l'export RGPD limitée à la largeur. Rendu bureau inchangé (captures de référence identiques sur le socle) | Le socle passe le test mobile |
| **Règles** : skill `interface-socle` § 5 (mobile, marge de 32 px dans les tests de mise en page), grille G8 « rendu à 320 px » | Les agents connaissent la règle avant d'écrire l'écran |

Limites : fiches, fenêtres et formulaires ouverts ne sont pas parcourus par le test mobile ; ses résultats ne remontent pas encore dans le rapport qualité (prévu avec la coquille mobile, v24.2).

## À faire à la mise à jour (v24.1)

1. Valider les garde-fous comme d'habitude.
2. Lancer `npm run check:lot`. Si le test mobile échoue, il nomme l'écran et le texte en cause : le plus souvent une grille à 2 ou 3 colonnes sans préfixe (`grid-cols-3` → `grid-cols-[minmax(0,1fr)] md:grid-cols-3`) ou un montant trop large dans une carte (utiliser `KpiCard`). La correction est une tâche de l'application.
3. Si l'application a gardé son propre `vite.config.ts` (conflit réglé avec `--garder`), y ajouter `enabled: process.env.KIT_COUVERTURE === '1'` dans `coverage` : sans cela, `check:lot` échoue en le disant.
4. Captures de référence : un écran qui contient un `Banner` dans une zone étroite peut changer (le bouton passe à la ligne) ; reprendre les captures Linux depuis l'artefact « qualite » de la CI, celles du poste avec `npm run captures:maj`, et noter la raison dans `docs/DECISIONS.md`.
