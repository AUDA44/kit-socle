# S02 · Types communs, normalisation, identifiants, listes du projet

**Lot** : 0 · Socle

## Objectif

Poser les types communs (enveloppe de collection, identifiants), la normalisation de texte et les listes de valeurs du projet.

## À lire avant de coder

- docs/socle/STOCKAGE_SECURITE.md §Format
- docs/DATA_MODEL.md

## Livrables

- src/core/domain : Enveloppe<T>, schéma Zod générique `collectionSchema`, ids (prochaine réf PREFIXE-nnn, id aléatoire préfixé), normaliser (accents, casse, espaces, découpage de listes de noms, rapprochement avec alias)
- src/core/projet : listes de valeurs du projet (projet.json), valeurs par défaut fournies par les modules (`listeDuProjet`)

## Critères d'acceptation

- [ ] `prochaineRef('CTR', ['CTR-001','CTR-012'])` → `CTR-013`
- [ ] Schéma générique : message lisible sur champ obligatoire manquant
- [ ] `npm run check` vert (dont `npm run deps`) ; aucune erreur console en `file://`

## Tests

- Vitest : ids, normaliser, schémas

## Fin de tâche

Cocher S02 dans `plan/PROGRESS.md`, commit `S02: Types communs, normalisation, identifiants, listes du projet`, tâche suivante.
