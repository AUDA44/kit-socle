# Prompts à coller à la main

Le plus simple : choisir l'agent voulu (**Cadreur**, **Constructeur**, **Relecteur**, **Expert**) dans la liste des agents du chat, dans une nouvelle conversation : son modèle est appliqué automatiquement. Les blocs ci-dessous servent si les agents n'apparaissent pas : copiez le bloc voulu dans le chat (nouvelle conversation) et remplacez « <votre texte> » ; choisissez alors vous-même le modèle : celui de `npm run modeles` (recommandés : Opus 5.5 pour cadrer et relire, Sonnet 5.5 pour construire).

## installer (premier prompt, dans un dépôt où le zip du kit vient d'être déposé)

Le texte complet est dans `PROMPT-DEMARRAGE.txt` (aussi dans la page de la version, sur GitHub) : à coller dans une session GitHub Copilot ouverte sur le dossier, sans worktree, agent par défaut.

## cadrer-application

```text
Cadre une nouvelle application sur le socle de ce dépôt. Si tu n'es pas l'agent Cadreur, lis `.github/agents/cadreur.agent.md` et applique-le à la lettre (le modèle ne bascule alors pas : Claude Opus 5.5 conseillé pour le cadrage, Claude Sonnet 5.5 pour la construction).

Ma description de départ : « <votre texte> »
```

## construire-application

```text
Construis l'application sur le socle de ce dépôt. Si tu n'es pas l'agent Constructeur, lis `.github/agents/constructeur.agent.md` et applique-le à la lettre.

Consigne supplémentaire (peut être vide) : « <votre texte> »
```

## relire-lot

```text
Relis le lot « <numéro> ». Si tu n'es pas l'agent Relecteur, lis `.github/agents/relecteur.agent.md` et applique-le à la lettre.
```

## ajouter-fonctionnalite

```text
Ajoute une nouvelle fonctionnalité (un nouveau module, ou l'extension d'un module existant) à l'application, sans casser l'existant.

Besoin exprimé : « <votre texte> »

1. Lis `docs/SPEC.md`, `docs/DATA_MODEL.md`, `docs/DECISIONS.md`, `docs/socle/ARCHITECTURE.md`, `docs/socle/DEFINITION_OF_DONE.md` et les `README.md` des modules existants.
2. **Mini-cadrage en 2 tours** (règles de `docs/cadrage/QUESTIONS.md`) : tour 1 = reformulation + questions du « Tour 2 — Détail par module » appliquées à ce besoin, avec défauts, et liens avec les modules existants (événements à publier / écouter) ; tour 2 = arbitrages et validation. Attends la réponse après chaque tour.
3. Après validation : mets à jour SPEC, DATA_MODEL, BUSINESS_RULES, DECISIONS ; crée les tâches `plan/tasks/Fxx-*.md` (numérotation à la suite, gabarit `docs/templates/TASK.template.md`, exécutant Constructeur ou Expert selon `docs/cadrage/QUESTIONS.md`) et ajoute un nouveau lot à la fin de `plan/PROGRESS.md` ; commit `Cadrage : <fonctionnalité>`.
4. Puis construis ces tâches selon le protocole de construction (contrôles selon `docs/socle/TESTS.md` : `npm run check:tache` à chaque tâche, `npm run check:lot` à la fin ; définition de « terminé » respectée, aucune régression : la suite E2E existante doit rester verte).
```

## mettre-a-jour-kit

```text
Mets à jour l'application vers la nouvelle version du kit (zip déposé dans `.kit/arrivee/`). Si tu n'es pas l'agent Expert, lis `.github/prompts/mettre-a-jour-kit.prompt.md` et applique-le à la lettre (Claude Opus 5.5 conseillé).
```
