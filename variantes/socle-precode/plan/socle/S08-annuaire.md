# S08 · Annuaire des personnes et calendrier (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé)

## Objectif

Prendre en main l'annuaire des personnes (rattachement des comptes, recherche, import Excel `importerPersonnes`) et le calendrier français (jours fériés, Pentecôte et Alsace-Moselle selon les options du projet, semaines).

Le code est **déjà écrit et testé** (repris de l'application Pilote, rendu générique). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/SOCLE-PRECODE.md

## À vérifier

- [ ] Tests de l'annuaire et du calendrier verts
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Champs de la fiche personne (`src/core/annuaire/domain/types.ts`) : garder les champs génériques ; un besoin propre au métier (absences, temps partiel, capacité, compétences…) se construit **dans un module**, qui lit l'annuaire sans le modifier
- [ ] Un droit « chacun modifie les siens » se déclare dans le module avec `proprietaire: true`

## Fin de tâche

Cocher S08 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S08: Annuaire des personnes et calendrier (vérifié, adapté)`, tâche suivante.
