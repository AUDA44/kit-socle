# S08 · Annuaire des personnes et calendrier

**Lot** : 0 · Socle

## Objectif

Noyau partagé des personnes (équipe / externes) et calendrier français (jours fériés), si le cadrage l'a retenu. Sinon : cocher « sans objet » avec la raison. Les besoins propres au métier (absences, capacité, compétences…) se construisent dans un module.

## À lire avant de coder

- docs/DECISIONS.md
- docs/socle/STACK.md (calendrier fourni)

## Livrables

- src/core/annuaire : personnes.json (identité, e-mail, fonction, entité, alias), sélecteurs publics, import Excel des personnes
- src/core/calendar : jours fériés (options Pentecôte et Alsace-Moselle), jours ouvrés, semaines

## Critères d'acceptation

- [ ] Jours ouvrés de la semaine du 11 novembre 2026 = 4
- [ ] `npm run check` vert (dont `npm run deps`) ; aucune erreur console en `file://`

## Tests

- Vitest : annuaire, jours fériés

## Fin de tâche

Cocher S08 dans `plan/PROGRESS.md`, commit `S08: Annuaire des personnes et calendrier`, tâche suivante.
