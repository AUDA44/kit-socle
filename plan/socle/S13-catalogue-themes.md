# S13 · Catalogue de thèmes importé de la référence Glassy v2

**Lot** : 0 · Socle (après S12)
**Statut** : Réalisée par le kit, à vérifier. Cette tâche décrit ce qui existe déjà. L'agent la relit, vérifie chaque critère ci-dessous, corrige l'écart éventuel, puis la coche.

## Objectif

Passer de deux thèmes (Classique, Glassy) à un catalogue de 20 thèmes proposables (11 actifs par défaut), importé automatiquement de la référence `docs/references/glassy-themes-v2.html`, avec un contrat de variables enrichi, des polices embarquées et des thèmes qui se résolvent seuls (heure, météo, saison). Aucun module ni composant n'est touché.

## À lire avant de coder

- docs/socle/THEMES.md (sections Catalogue, Ajouter un thème, Thèmes intelligents)
- plan/socle/S12-themes.md (mécanisme de base)
- src/core/themes : `registre.ts`, `dynamique.ts`, `appliquer.ts`, `catalogue.genere.ts`, `themes.test.ts`
- tools/importer-themes.mjs et src/styles/themes/*.css
- La référence `docs/references/glassy-themes-v2.html` pèse environ 770 Ko : **ne jamais l'ouvrir en entier**, la chercher avec `grep -n` (registre des thèmes : `window.GlassyThemes = [`).

## Livrables (déjà présents)

| Livrable | Où | Contenu |
|---|---|---|
| Script d'import | `tools/importer-themes.mjs`, lancé par `npm run themes:importer` | Lit la référence, convertit les variables de chaque mode (`--glass` devient `--surface`, `--text` devient `--ink`, `--c1` devient `--chart-1`…), écrit un CSS par thème, `catalogue.genere.css` et `catalogue.genere.ts`. Ne touche ni Classique ni Glassy. Affiche les variables de décor reprises telles quelles. |
| CSS générés | `src/styles/themes/<id>.css` (25 fichiers) + `catalogue.genere.css` (imports) | Un bloc `[data-theme='<id>']` (clair + variables communes) et un bloc `[data-theme='<id>'][data-mode='sombre']`. En-tête « GÉNÉRÉ… ne pas modifier à la main ». |
| Métadonnées | `src/core/themes/catalogue.genere.ts` | `CATALOGUE_IMPORTE` (type `ThemeDefinition`) et `FICHIERS_THEMES_IMPORTES`. |
| Contrat de variables | `registre.ts` : `VARIABLES_THEME` (propres au mode, définies en clair et en sombre) et `VARIABLES_THEME_COMMUNES` (polices, flou, rayons, `--nav-bar`, `--accent-glow`, définies une fois) | Remplace l'ancien contrat réduit. Les variables de décor (`--flake`, `--rain`, `--spot`, `--star`, `--fog`, `--heart`, `--leaf`, `--moon`, `--bat`, `--tag`, `--sheen`…) sont reprises telles quelles dans le CSS du thème qui les utilise. |
| Définition de thème | `ThemeDefinition` : `categorie`, `pastilles`, `halos`, `animation`, `effet`, `masque`, `actifParDefaut`, `dynamique`, `variantes`, `saison`, `apercu` | `masque` : variante interne jamais proposée seule. `actifParDefaut` : faux pour les 9 thèmes de saison. |
| Polices | `src/styles/fonts.ts`, paquets `@fontsource/*` figés dans `package.json` | Sous-ensemble `latin`, graisses utiles seulement. Aucun chargement réseau. Familles : IBM Plex Sans et Mono (socle), Manrope, Inter Tight, Atkinson Hyperlegible, DM Sans, Montserrat, Nunito (texte), Playfair Display, Fraunces, DM Serif Display, Creepster, Bebas Neue (titres). |
| Résolution dynamique | `src/core/themes/dynamique.ts` | `phaseHeure` (heure), `meteoDepuisCodeWmo` (météo), `saisonCourante` (saison + clé), `themesAutorises`, `themeEffectif` (saison, puis heure ou météo). |
| Application | `appliquer.ts` | `appliquerApparence` pose `data-theme` (variante CSS), `data-mode`, `data-decor`, `data-animation`, `data-effet`, `data-transparence`. Priorité du mode : administrateur, puis thème dynamique (heure), puis utilisateur, puis poste. |
| Schéma | `parametresApparenceSchema` | Ajoute `themesAutorises` et `saisonsAuto` (le reste de l'évolution du schéma est dans S16). |

## Contenu du catalogue

| Famille | Thèmes (id) | Actifs par défaut |
|---|---|---|
| Socle | `classique`, `glassy` | oui |
| Importés | `agrume`, `ardoise`, `onyx`, `platine`, `contraste`, `daltonisme`, `basse-lumiere` | oui |
| Intelligents | `heure` (variantes `heure-aube`, `heure-jour`, `heure-crepuscule`, `heure-nuit`), `meteo` (variantes `meteo-soleil`, `-pluie`, `-neige`, `-brouillard`, `-orage`) | oui |
| Saisons et fêtes | `valentin`, `saint-patrick`, `printemps`, `fete-musique`, `ete`, `halloween`, `climat`, `blackfriday`, `noel` | non |

Les 9 variantes sont `masque: true`. Total : 20 thèmes proposables, dont 11 actifs par défaut et 9 de saison, plus 9 variantes masquées (25 fichiers CSS importés).

## Critères d'acceptation

- [ ] `npm run themes:importer` relancé deux fois de suite ne change aucun fichier (sortie stable, diff vide)
- [ ] Chacun des 25 CSS importés définit toutes les variables de `VARIABLES_THEME` en clair et en sombre, et celles de `VARIABLES_THEME_COMMUNES` en clair (test)
- [ ] Chaque CSS importé est atteignable depuis `tokens.css` (directement ou via `catalogue.genere.css`) (test)
- [ ] Chaque famille de police citée par un thème est embarquée dans `fonts.ts` ou est une police système connue (test)
- [ ] Texte principal et fond, texte et surface : contraste AA ≥ 4,5 dans chaque thème × clair/sombre (test)
- [ ] Heure : 5-8 h aube (clair), 8-18 h jour (clair), 18-21 h crépuscule (sombre), 21-5 h nuit (sombre), minuit compris
- [ ] Météo : codes WMO 0-1 soleil ; 2, 3, 45, 48 brouillard ; 71-77, 85, 86 neige ; 95 et plus orage ; le reste pluie
- [ ] Saison : bornes incluses, Noël (1er déc. au 6 janv.) à cheval sur deux années avec une clé par occurrence (`noel-2026`)
- [ ] Aucun thème de saison dans `themesAutorises(PARAMETRES_APPARENCE_DEFAUT)`
- [ ] Aucune URL distante dans `src/styles/themes/*.css` ni dans `dist/` (`rg "https?://" src/styles/themes` ne renvoie rien)
- [ ] Classique et Glassy sont inchangés par rapport à S12 (captures comparées)
- [ ] `npm run check` vert

## Tests

- Vitest (`src/core/themes/themes.test.ts`) : registre et identifiants uniques, 11 thèmes actifs par défaut, variables complètes, contraste AA, imports CSS, polices embarquées, repli sur Classique, heure, météo, saison (dont chevauchement d'année), saison automatique avec dérogation, thèmes dynamiques, application des attributs
- Contrôle manuel : lancer l'application et parcourir chaque thème en clair et en sombre depuis Administration › Apparence

## Fin de tâche

Cocher S13 dans `plan/PROGRESS.md` (« vérifiée »), noter les écarts corrigés, commit `S13: Catalogue de thèmes`, tâche suivante. Les décors animés sont posés par S14, les menus et effets par S15, les préférences par S16, les outils par S17.
