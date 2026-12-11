# Passer une application au Kit Socle v17

> Note de mise à jour (procédure générale : `docs/socle/MISE-A-JOUR-KIT.md`, commande `/mettre-a-jour-kit`). Mise à jour garantie depuis la v12.2.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| `npm run plan:vagues` | Montre, lot par lot, les tâches qui peuvent avancer en même temps (« Dépend de », modules, « Socle touché ») et estime les délais séquentiel et parallèle (fusions vérifiées comprises) : parallèle conseillé seulement s'il fait gagner au moins 15 min et 30 % |
| Construction parallèle (option) | Avec Claude Code ou claude.ai : jusqu'à 3 sous-agents `constructeur-parallele` en même temps, chacun dans son worktree (`.claude/worktrees/`, ignoré par Git) et sa branche `tache/<id>` |
| `npm run construire:fusionner -- <ids>` | Fusion d'une vague : périmètre contrôlé, ajouts réunis dans les fichiers communs, contrôle complet, puis cases cochées et journal (`plan/journal/<id>.md` ajouté à `plan/JOURNAL.md`) |
| Gabarit de tâche | Nouveau champ « Socle touché » ; « Dépend de » limité aux dépendances réelles |
| Tableaux (`Table`, `TableauPagine`) | En-tête collant sur fond opaque : contraste conforme en verre sombre et lignes qui ne transparaissent plus au défilement |
| Registre des modules | `src/modules/index.ts` : un module par ligne (outil `nouveau-module`), pour des ajouts sans conflit |
| Garde-fous | `garde-claude` applique ses règles dans les worktrees ; `garde-fous` ignore `.claude/worktrees/` |

## Comportement après la mise à jour

Essai réel de la v17 : 5 tâches courtes, 2 processeurs : séquentiel 30 min, parallèle 33 min et environ 3 fois plus de jetons. Le parallèle ne sert donc que pour de gros lots de tâches longues et indépendantes.

**Rien ne change** tant que la construction parallèle n'est pas activée : l'application reste séquentielle. Pour l'activer (Claude Code ou claude.ai seulement) :

1. `npm run plan:vagues` (ajouter `-- --duree <min>` si les tâches durent nettement plus de 8 min) : si la conclusion est « Le mode parallèle est utile pour cette application », continuer ; sinon, rester en séquentiel.
2. Noter le choix dans `docs/DECISIONS.md` (D02) et ajouter dans `package.json` : `"construction": { "parallele": 3 }` (fichier protégé : validation humaine des garde-fous).
3. `/construire-application` : la commande devient orchestrateur (point 4 bis).

## Points d'attention

- **Application en v16** (mise à jour faite par l'outil v16 de l'application) : l'outil annonce un conflit sur `src/modules/index.ts`. **Ne pas l'arbitrer** (ni `--garder` ni `--prendre` : `--prendre` désenregistrerait les modules de l'application) : appliquer la mise à jour ; l'adaptation v17 réécrit le registre un module par ligne et retire ce conflit (ligne « rien à arbitrer » du rapport). Si elle ne l'a pas fait (registre retouché à la main), arbitrer en C (fusion à la main).
- **Captures** : la capture de référence `glassy-sombre` change si l'accueil de l'application montre un tableau (en-tête désormais opaque) : `npm run captures:maj` après vérification.
- **Construction parallèle sur une application existante** : renseigner « Socle touché » dans les tâches restantes avant `npm run plan:vagues` (absent, il vaut « non » et les vagues sont trop optimistes).

## Vérifications

- `npm run plan:vagues` s'exécute et affiche les vagues.
- `.claude/worktrees/` est dans `.gitignore`.
- `npm run garde-fous` et `npm run check:lot` sont verts.
