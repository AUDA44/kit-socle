# S09 · Excel générique, assistant d'import, administration

**Lot** : 0 · Socle

## Objectif

Moteur Excel et assistant d'import qui orchestrent les importeurs déclarés par les modules ; écran Administration (utilisateurs, espaces, données).

## À lire avant de coder

- docs/socle/EXCEL.md
- docs/socle/STOCKAGE_SECURITE.md
- docs/EXCEL.md (contrats de l'application)

## Livrables

- src/core/excel : lecture ExcelJS (formules, hyperliens, dates), détection par signature, correspondance par titres, contrôles déclaratifs, rapprochement des personnes, fusion (3 modes, empreintes, conflits), export générique, assistant 4 étapes avec instantané avant écriture
- src/core/admin : Utilisateurs (liste, fiche, rôles par espace, actif, réinitialisation), Espaces (création, options, apparence), Données (sauvegardes via `depot.sauvegardes` : lister, comparer, restaurer, sauvegarder maintenant ; verrous en V1 ; journal filtrable ; référentiels ; éditeur JSON validé par Zod passant par `Depot`). Les comptes passent par `Authentification.administration`.

## Critères d'acceptation

- [ ] Un importeur fictif de test est détecté, contrôlé et fusionné
- [ ] Désactiver un compte bloque sa connexion sans perdre son historique
- [ ] `npm run check` vert (dont `npm run deps`) ; aucune erreur console en `file://`

## Tests

- Vitest : moteur Excel sur un classeur généré en test, fusion et conflits
- Playwright : administration (utilisateur, sauvegarde, comparaison)

## Fin de tâche

Cocher S09 dans `plan/PROGRESS.md`, commit `S09: Excel générique, assistant d'import, administration`, tâche suivante.
