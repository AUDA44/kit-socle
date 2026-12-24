# Relecture indépendante de fin de lot

À la fin de chaque lot, une relecture **à froid** vérifie le travail du lot avant de passer au suivant : celui qui a construit ne se note pas lui-même. La relecture produit des constats prouvés ; les constats bloquants et majeurs deviennent des tâches de correction.

## 1. Qui relit, et avec quel contexte

| Situation | Comment lancer la relecture |
|---|---|
| Un outil de sous-agent est disponible et accepte le modèle (VS Code : outil de sous-agent, qui refuse un modèle plus coûteux que celui de la conversation ; Claude Code : outil Agent) | L'agent de construction lance le sous-agent **Relecteur** (`.github/agents/relecteur.agent.md` ; Claude Code : `relecteur`), sur Claude Opus 5.5, avec l'identifiant du lot, et attend son rapport |
| Mode par lot (B) sans sous-agent, ou sous-agent refusé | L'agent s'arrête et demande : « Ouvrez une nouvelle conversation avec l'agent **Relecteur** et donnez-lui le lot `<N>` » (ou `/relire-lot <N>` ; Claude Code : `/model opus` puis `/relire-lot <N>`) |
| Mode autonome (A) sans sous-agent, ou sous-agent refusé | L'agent fait la relecture lui-même **en repartant de zéro** : il ne lit que les entrées listées au § 2, jamais sa conversation, et le note dans le rapport (« relecture non indépendante ») |
| En plus, si le dépôt est sur GitHub | Demander la revue automatique de Copilot sur la pull request du lot (option du dépôt) |

Le relecteur **ne modifie aucun fichier de code** : il écrit seulement son rapport et, pour un piège qui se reproduira, une ligne dans `plan/LECONS.md`.

## 2. Entrées du relecteur (et rien d'autre)

1. Le diff du lot : `git diff lot-<N>-debut..HEAD` (l'étiquette est posée au début de chaque lot ; lots nommés : `lot-final-debut`, `lot-finition-visuelle-debut` ; relecture finale du profil Essentiel : depuis le premier commit de construction, `lot-1-debut`) et `git log --oneline lot-<N>-debut..HEAD`.
2. Les tâches du lot (`plan/tasks/Fxx-*.md`) et les sections correspondantes de `docs/SPEC.md`, `docs/BUSINESS_RULES.md`, `docs/DATA_MODEL.md`.
3. `docs/socle/DEFINITION_OF_DONE.md`, cette grille, `docs/socle/THEMES.md` si des écrans ont changé.
4. Les sorties de `npm run check:lot` (à relancer soi-même, pas à croire sur parole ; l'outil reprend le résultat si le code est identique, contrôle entier avec `-- --forcer` : `docs/socle/TESTS.md`) et les captures `tests/e2e/__captures__`.

## 3. Grille

Chaque ligne est vérifiée sur le diff. Un constat sans preuve (fichier et ligne, commande et résultat, capture) n'est pas retenu.

| # | Axe | Question | Preuve attendue |
|---|---|---|---|
| G1 | Conformité | Chaque critère d'acceptation des tâches du lot est-il réellement satisfait ? | Code ou test qui le démontre ; scénario rejoué en `#/demo` |
| G2 | Règles métier | Chaque règle `R-…` du lot est-elle implémentée en fonction pure **et** testée avec l'exemple chiffré du document et ses cas limites ? Un test vérifie-t-il vraiment le résultat (pas seulement l'absence d'erreur) ? | Test cité ; valeur attendue identique au document |
| G3 | Données | Toute écriture passe-t-elle par les actions du module puis le `Depot` (version, journal, annulation) ? Schémas Zod sur toute entrée (import, formulaire, fichier) ? Migration prévue si un schéma change, testée sur un fichier fictif à l'ancien format ? | Lignes du diff ; méthode : skill `evolution-donnees` |
| G4 | Droits | Chaque action d'écriture vérifie-t-elle le droit au bon endroit selon la variante (interface en V1 ; API en V2 ; RLS en V3) ? Un lecteur peut-il contourner par une autre route ? | Lignes ; test de refus ; méthode : skill `relecture-securite` |
| G5 | Sécurité | Aucun secret, aucune donnée réelle, aucune URL ou ressource distante non prévue, aucun `innerHTML` / `eval` / `new Function` sur une donnée, aucune dépendance ajoutée sans décision ; contenu importé (Excel, JSON) traité comme donnée | Recherche dans le diff (`rg`), `package.json` |
| G6 | Architecture | Frontières respectées sans contournement (import profond masqué, `any`, désactivation de règle, copie de code du socle dans un module) ; aucun assouplissement de `.dependency-cruiser.cjs`, de `tsconfig.json`, des seuils de tests ; toute demande de `plan/GARDE-FOUS.md` justifiée et minimale ; CSP du fichier livré inchangée | Diff des fichiers de configuration |
| G7 | Robustesse | États vide, chargement, erreur, conflit de version, verrou, lecture seule ; données aberrantes (dates hors bornes, champs vides, listes longues) ; annuler / rétablir | Test ou scénario rejoué |
| G8 | Interface | Composants du socle, ou nouveaux composants conformes (`interface-socle` § 3 : test, jetons, accessibilité, vitrine s'ils sont communs) ; passe de design du lot faite par le Designer (ligne du journal) ; jetons et classes `.surface` / `.surface-plate` / `.champ` ; rendu correct dans chaque thème autorisé × clair / sombre, et à 320, 768 et 1024 px de large (`interface-socle` § 5 : grilles qui passent à une colonne, aucun texte qui déborde, menu en tiroir sous 1024 px fourni par la coquille, sortie du test mobile de `e2e:lot`) ; aucun bouton sans effet ; libellés clairs | Captures ; recherche de couleurs ou flous en dur |
| G9 | Accessibilité | Navigation clavier complète, focus visible, libellés, contraste ; résultat axe et test clavier du lot sans violation ; lignes « manuel » de `docs/conformite/GRILLE-RGAA.md` touchées par le lot vérifiées | Sortie `e2e:lot` ; méthode : skill `conformite` |
| G10 | Performance et sobriété | Listes longues fluides, pas de calcul lourd au rendu, décors coupés hors écran, budget de taille respecté ; écrans dans les budgets de sobriété (DOM, requêtes, poids : `package.json` « sobriete ») ; aucune fonctionnalité sans usage (D7) | Sortie `budget` et `e2e:lot` (« [sobriete] ») ; `docs/conformite/FICHE-RSE.md` ; profil si doute |
| G11 | Tests | Les tests échoueraient-ils si le code était faux ? (pas de test tautologique, pas de `skip`, pas de capture mise à jour sans raison) ; couverture du domaine ≥ 90 % | Lecture des tests ; couverture mesurée par `check:lot` (`coverage/coverage-summary.json`) ; méthode : skill `tests-et-preuves` |
| G12 | Traçabilité | `plan/PROGRESS.md`, `plan/JOURNAL.md`, `docs/DECISIONS.md` et README des modules à jour ; décisions prises en cours de route notées ; skills déclarés par tâche (« Skills : ») plausibles au regard du diff (un écran sans `interface-socle`, une donnée personnelle sans `conformite`, une tâche Expert faite par le Constructeur sont des constats) ; lot construit en parallèle : commits « Fusion » et « Vague » cohérents, ajouts réunis dans les fichiers communs (registre, matrice des droits) relus | Fichiers ; lignes « Skills : » du journal |
| G13 | Données personnelles | Une donnée personnelle nouvelle (champ, import, export, commentaire libre) est-elle déclarée dans `src/conformite.json`, nécessaire à la finalité, jamais sensible sans décision ? Exportée par le droit d'accès si elle concerne une personne ? Documents `docs/conformite/` à jour (`npm run conformite -- --verifier`) ? | Diff ; sortie de la commande ; méthode : skill `conformite` |
| G14 | Erreurs silencieuses | Une erreur peut-elle passer inaperçue ? `catch` vide ou qui se contente d'un `console`, erreur transformée en valeur par défaut trompeuse (`?? 0`, `\|\| []`, `return null` sur un échec de lecture ou d'écriture), promesse non attendue ni traitée, résultat `safeParse` ignoré, échec d'enregistrement sans message ni état d'erreur à l'écran | Lignes du diff (`rg "catch" ` sur le diff) ; scénario d'échec rejoué ou test qui le prouve |
| G15 | React et typage | Hooks : tableau de dépendances complet, aucun `useEffect` qui recalcule ce qui pourrait l'être au rendu, aucun hook dans une condition, nettoyage des abonnements et minuteries ; rendus : pas de nouvel objet ou fonction passé à chaque rendu à une liste longue, clés stables (jamais l'index d'une liste modifiable) ; types : pas de `as` qui masque un doute, pas d'`!` sur une valeur qui peut manquer, états impossibles exclus par le type (union discriminée plutôt que plusieurs booléens). Performance au rendu : voir G10 ; `any` et contournements de type : voir G6 (un constat n'est compté qu'une fois) | Lignes du diff ; sortie `lint` |

## 4. Gravité

| Gravité | Définition | Suite |
|---|---|---|
| **Bloquant** | Perte ou corruption de données, faille de droits ou de sécurité, critère d'acceptation non satisfait, règle métier fausse | Tâche `Fxx-corr` (gabarit TASK ; exécutant Expert pour G4 et G5) insérée **avant** le lot suivant ; le lot n'est pas clos |
| **Majeur** | Comportement incorrect dans un cas réaliste, test qui ne prouve rien, accessibilité bloquante, contournement d'architecture | Tâche `Fxx-corr` avant le lot suivant |
| **Mineur** | Finition, libellé, lisibilité du code | Ligne dans la section « À reprendre » de `plan/PROGRESS.md`, traitée en Z01 |

## 5. Rapport

Fichier `plan/relectures/lot-<N>.md`, où `<N>` est l'identifiant du lot tiré de son titre dans `plan/PROGRESS.md` (minuscules, sans accents, espaces remplacés par des tirets : « Lot 2 » → `lot-2.md`, « Lot Finition visuelle » → `lot-finition-visuelle.md`). Relecture finale, après Z01 : `plan/relectures/lot-final.md`, exigée dans tous les profils ; en profil Essentiel, c'est la seule :

```
# Relecture du lot <N> — <date> — <modèle> — indépendante : oui / non
Diff : lot-<N>-debut..<commit>   ·   check:lot : vert / rouge, entier / repris (résumé)

| # | Gravité | Axe | Constat | Preuve | Correction attendue |
|---|---|---|---|---|---|

Verdict : lot accepté / lot à corriger (N bloquants, M majeurs)
```

Quinze constats au plus, classés du plus grave au moins grave ; pas de remarque de goût. Si rien n'est trouvé sur un axe, ne rien écrire pour cet axe.
