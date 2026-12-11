# S11 · Interface premium : bibliothèque visuelle, graphiques, mouvement, fonds animés, vitrine

**Lot** : 0 · Socle (à réaliser juste après S01)

## Objectif

Porter la bibliothèque `@core/ui` au niveau d'une application professionnelle, riche et vivante, avec les skills de design du dépôt, et la rendre visible dans une page vitrine qui sert de référence aux modules et de support de relecture.

## À lire avant de coder

- `.github/skills/interface-socle/SKILL.md` (en entier : contraintes, catalogue, critères)
- `DESIGN.md` et `PRODUCT.md` (racine, produits au cadrage)
- impeccable : `reference/new-work.md`, `reference/craft-floor.md`, `reference/visualize.md`, `reference/animate.md`
- motion-design : `director/decision-framework.md`, `patterns/*.md`
- ui-ux-pro-max : `references/quick-reference.md`, `references/pro-rules.md`, `data/charts.csv`
- docs/socle/UI_SYSTEME.md

## Livrables

- `src/styles/tokens.css` complété depuis `DESIGN.md` : couleurs (clair / sombre), échelle d'espacement, rayons, ombres, durées et courbes de mouvement, palette des graphiques (catégorielle, séquentielle, divergente) lisible dans les deux thèmes
- `src/core/ui` : tout le catalogue du § 3 de `interface-socle` (boutons et états, saisie, retours, données, KPI avec compteur et sparkline, navigation, onglets animés, transitions de page, éléments partagés, squelettes, états vides illustrés en SVG)
- `src/core/ui/graphiques` : enveloppes Recharts thémées (courbe, aire, barres groupées / empilées, anneau, jauge, entonnoir, burndown, radar, carte de chaleur, sparkline) avec info-bulle, légende cliquable, `onSelection` (clic = filtre), animation d'entrée, état vide, mode impression
- `src/core/ui/FondAnime.tsx` : variantes `aurore`, `constellation`, `grille` ; pause onglet masqué, ≤ 30 images/s, image fixe si mouvement réduit, désactivable dans les préférences ; appliqué à la connexion, l'accueil, les états vides et la présentation
- `src/core/motion` : préréglages framer-motion (entrées, cascade, sorties, ressorts) tirés des jetons, hook `useMouvementReduit`
- Page `#/vitrine` (réservée aux administrateurs et au mode démo) : chaque composant, chaque état, chaque graphique avec données fictives, dans chaque thème (Classique, Glassy) et chaque mode
- Composants construits sur `.surface`, `.surface-plate`, `.champ` et les variables de `src/styles/themes/` (voir docs/socle/THEMES.md)
- `DESIGN.md` mis à jour (composants et règles d'usage)
- Écran de mesure `#/vitrine/performance` : tableau de 2 000 lignes fictives (`data-testid="perf-ligne"`), champ de filtre (`perf-filtre`), compteur de résultats (`perf-resultat`), tri et défilement ; utilisé par `tests/e2e/perf/` selon le choix de performance du cadrage

## Critères d'acceptation

- [ ] Aucune ressource distante dans `dist/` (`npm run build` le vérifie) ; polices et icônes embarquées
- [ ] Vitrine complète, sans erreur console, en clair et en sombre ; captures Playwright jointes au compte rendu
- [ ] `prefers-reduced-motion` : plus aucune animation hors fondus courts (test E2E avec émulation)
- [ ] Contraste AA de toutes les paires de jetons (test Vitest sur les jetons)
- [ ] Passe impeccable `critique` + `audit` sur la vitrine, corrections faites
- [ ] `npm run check:all` vert ; poids du fichier livré noté dans le compte rendu

## Tests

- Vitest : contrastes des jetons, préréglages de mouvement, enveloppes de graphiques (données vides, valeurs extrêmes)
- Playwright : vitrine en clair et sombre (captures), mouvement réduit, navigation clavier dans la vitrine

## Fin de tâche

Cocher S11 dans `plan/PROGRESS.md`, commit `S11: Interface premium`, tâche suivante.
