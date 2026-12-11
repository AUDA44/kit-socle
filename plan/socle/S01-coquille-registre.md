# S01 · Coquille, registre de modules, bus d'événements, composants de base

**Lot** : 0 · Socle

## Objectif

Mettre en place la coquille de l'application construite **à partir du registre de modules**, le bus d'événements et la bibliothèque de composants.

## À lire avant de coder

- docs/socle/ARCHITECTURE.md (Contrats, Règles)
- docs/socle/UI_SYSTEME.md
- .github/skills/interface-socle/SKILL.md (§ 1 contraintes ; le catalogue complet est livré par S11)
- docs/DECISIONS.md (apparence, langue)

## Livrables

- src/core/registry : ModuleDefinition, registre (validation : ids uniques, routes sans collision, droits connus), contexte de module
- src/core/events : bus typé synchrone, EventMap extensible, désabonnement, isolation des erreurs d'abonnés
- src/core/app : App, Shell (menu par sections depuis le registre, compteurs, pied avec synchro et utilisateur), router par hash, ThemeProvider, mode présentation, raccourcis globaux, page d'accueil provisoire
- src/core/ui : tous les composants de UI_SYSTEME.md (y compris Kanban, Gantt, calendrier, carte de chaleur et assistant génériques, utilisables par les modules)
- Apparence décidée au cadrage appliquée dans src/styles/tokens.css

- `window.__ROUTES__` : liste des routes déclarées par les modules (chemins du registre), exposée pour les contrôles de fin de lot (accessibilité et captures de tous les écrans, `tests/e2e/lot/routes.ts`)

## Critères d'acceptation

- [ ] Un module fictif de test (dans les tests uniquement) ajoute route, menu et compteur sans toucher au socle
- [ ] Retirer ce module n'affecte rien ; aucune erreur console en file://
- [ ] `npm run check` vert (dont `npm run deps`) ; aucune erreur console en `file://`

## Tests

- Vitest : registre (collisions refusées), bus (ordre, erreurs isolées), router
- Playwright : navigation, thème, présentation

## Fin de tâche

Cocher S01 dans `plan/PROGRESS.md`, commit `S01: Coquille, registre de modules, bus d'événements, composants de base`, tâche suivante.
