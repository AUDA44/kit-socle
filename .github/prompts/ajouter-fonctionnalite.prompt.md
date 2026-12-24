---
agent: Constructeur
description: Ajout d'une fonctionnalité : mini-cadrage en 2 tours puis construction complète.
---

Ajoute une nouvelle fonctionnalité (un nouveau module, ou l'extension d'un module existant) à l'application, sans casser l'existant.

Besoin exprimé : le texte saisi après la commande

1. Lis `docs/SPEC.md`, `docs/DATA_MODEL.md`, `docs/DECISIONS.md`, `docs/socle/ARCHITECTURE.md`, `docs/socle/DEFINITION_OF_DONE.md` et les `README.md` des modules existants.
2. **Mini-cadrage en 2 tours** (règles de `docs/cadrage/QUESTIONS.md`) : tour 1 = reformulation + questions du « Tour 2 — Détail par module » appliquées à ce besoin, avec défauts, et liens avec les modules existants (événements à publier / écouter) ; tour 2 = arbitrages et validation. Attends la réponse après chaque tour.
3. Après validation : mets à jour SPEC, DATA_MODEL, BUSINESS_RULES, DECISIONS ; crée les tâches `plan/tasks/Fxx-*.md` (numérotation à la suite, gabarit `docs/templates/TASK.template.md`, exécutant Constructeur ou Expert selon `docs/cadrage/QUESTIONS.md`) et ajoute un nouveau lot à la fin de `plan/PROGRESS.md` ; commit `Cadrage : <fonctionnalité>`.
4. Construis ces tâches selon le protocole de construction (contrôles selon `docs/socle/TESTS.md` : `npm run check:tache` à chaque tâche, `npm run check:lot` à la fin ; définition de « terminé » respectée, aucune régression : la suite E2E existante doit rester verte) ; tâches « Exécutant : Expert » : comme pendant la construction, selon le modèle du Constructeur choisi au cadrage (question M, `npm run modeles`).
