# S12 · Gestion des thèmes : Classique et Glassy, choix réservé à l'administrateur

**Lot** : 0 · Socle (après S11 et S09)

## Objectif

Rendre le thème de l'application choisissable par l'administrateur, avec deux thèmes livrés (Classique inchangé, Glassy), chacun en clair et sombre, et un mécanisme qui permet d'ajouter d'autres thèmes sans toucher aux modules.

## À lire avant de coder

- docs/socle/THEMES.md (en entier)
- src/core/themes (registre, application, décor : déjà fournis et testés) et src/styles/themes/*.css
- .github/skills/interface-socle/SKILL.md

## Livrables

- Paramètres d'apparence persistés par le `Depot` : collection `parametres`, document `apparence` (schéma `parametresApparenceSchema`), lecture au démarrage, application immédiate, mise en cache locale (`memoriserApparence`) pour éviter tout flash au chargement suivant, prise en compte des changements reçus des autres postes
- Droit `admin.apparence` (administrateurs seulement) déclaré dans le registre des droits ; écriture refusée sinon (interface, et selon la variante : serveur V2, politique RLS V3)
- Écran **Administration › Apparence** : une carte par thème du registre avec vignette d'aperçu (clair et sombre), choix du mode (au choix de chaque utilisateur / toujours clair / toujours sombre), option « Halos décoratifs », option « Réduire la transparence pour tous », bouton « Mode sobre » (applique `REGLAGES_SOBRES` de `src/core/themes/sobriete.ts` : sans halos ni décors animés, surfaces opaques ; état « Mode sobre actif » affiché quand `estModeSobre`), bouton « Prévisualiser pour moi » (session seulement), bouton « Appliquer à toute l'application » avec confirmation, date et auteur de la dernière modification ; changement journalisé
- Bascule clair / sombre dans le menu utilisateur, visible seulement quand le mode est « au choix de chaque utilisateur » (`memoriserModeUtilisateur`)
- Tous les composants de `@core/ui` passent par `.surface`, `.surface-plate`, `.champ` et les variables du thème ; aucun fond, rayon, ombre ou flou en dur (vérifié par une recherche dans le code : `rg "backdrop-filter|rgba\(" src --glob '!src/styles/**'` ne renvoie rien hors exceptions documentées)
- `DecorTheme` rendu par la coquille ; `FondAnime` (S11) désactivé quand le thème a son propre décor
- Vitrine `#/vitrine` : sélecteur thème × mode pour relire chaque composant dans les 4 combinaisons

## Critères d'acceptation

- [ ] Classique clair et sombre strictement identiques au rendu d'avant S12 (captures comparées)
- [ ] Glassy conforme au tableau de docs/socle/THEMES.md (valeurs calculées vérifiées par Playwright : fond, surfaces, rayon 20 px, halos)
- [ ] Un utilisateur non administrateur ne voit pas l'écran Apparence et ne peut pas modifier le document `apparence`
- [ ] Changement appliqué à tous les postes (rechargement ou synchronisation), sans flash au démarrage
- [ ] Transparence réduite (poste ou option) : surfaces opaques, halos masqués ; navigateur sans `backdrop-filter` : repli opaque
- [ ] Contraste AA du texte principal et secondaire dans les 4 combinaisons (test)
- [ ] Ajout d'un 3e thème de test (dans les tests uniquement) sans modifier aucun module ni composant
- [ ] `npm run check:all` vert

## Tests

- Vitest : registre, résolution du mode, droits (admin / non-admin), schéma, thème de test ajouté dynamiquement
- Playwright : changement par l'administrateur puis rechargement, refus pour un contributeur, 4 combinaisons de la vitrine (captures), émulation `prefers-reduced-transparency`

## Fin de tâche

Cocher S12 dans `plan/PROGRESS.md`, commit `S12: Gestion des thèmes`, tâche suivante.
