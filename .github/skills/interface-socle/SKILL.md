---
name: interface-socle
description: Règles d'interface de ce dépôt. À utiliser AVANT toute création ou modification d'écran, de composant, de graphique, d'animation ou de fond animé, et pour les passes de design de fin de lot. Indique comment combiner les skills ui-ux-pro-max, impeccable et motion-design avec les contraintes du socle (fichier unique hors ligne, stack figée, jetons, accessibilité).
---

# Interface du socle — mode d'emploi des skills de design

Ce dépôt embarque trois skills de design tiers dans `.github/skills/` : **ui-ux-pro-max** (bases de styles, palettes, typographies, règles UX, graphiques), **impeccable** (direction artistique, critique, audit, finition) et **motion-design** (principes d'animation, chorégraphie, timings). Ce skill-ci dit **quand** les utiliser et **quelles contraintes du socle priment** sur leurs conseils.

## 1. Contraintes qui priment toujours

| Sujet | Règle du socle (prime sur tout skill) |
|---|---|
| Ressources | Aucune ressource distante : pas de Google Fonts, CDN, GSAP par CDN, images en ligne. Polices via `@fontsource/*` importées dans `src/styles/fonts.ts` (sous-ensemble `latin`), icônes `lucide-react`, illustrations en SVG dans le code. |
| Stack | React + Tailwind + variables CSS de `src/styles/tokens.css` + framer-motion + Recharts. Pas de GSAP, Three.js, Lottie ni autre bibliothèque sans décision notée dans `docs/DECISIONS.md` et vérifiée dans le build mono-fichier. |
| Thèmes | Tout composant fonctionne dans **chaque thème × chaque mode** (Classique, Glassy ; clair, sombre) : surfaces principales `.surface` (flou du thème), éléments répétés `.surface-plate` (jamais de flou : lignes, cartes de kanban, barres de Gantt), champs `.champ`. Jamais de fond, rayon, ombre ou `backdrop-filter` en dur. Voir `docs/socle/THEMES.md`. |
| Couleurs | Uniquement par jetons (`var(--…)` / classes Tailwind reliées aux jetons). Jamais de hex dans un composant. Thèmes clair et sombre obligatoires. |
| Composants | Les modules composent `@core/ui` ; un besoin visuel nouveau devient un composant du socle (avec sa place dans la vitrine `#/vitrine`), pas un style local. |
| Mouvement | framer-motion ; `prefers-reduced-motion` coupe tout sauf les fondus ≤ 150 ms ; jamais d'animation de `width`/`height`/`top`/`left` (utiliser `transform`, `opacity`, `layout`). |
| Accessibilité | AA, focus visible, clavier complet, libellé texte à côté de toute couleur porteuse de sens. |
| Mode de surface | Une application métier est en mode **Operate** (impeccable) : la précision et la lisibilité priment sur l'expression. L'expressivité est réservée aux surfaces listées en § 3 (connexion, accueil, états vides, présentation). Ignorer les recommandations « landing page / conversion » de ui-ux-pro-max. |
| Fichiers de contexte | `PRODUCT.md` et `DESIGN.md` à la racine (produits au cadrage) sont la référence de design de l'application ; les tenir à jour quand une décision visuelle change. |

## 2. Quel skill, à quel moment

| Moment | Skill et usage |
|---|---|
| Cadrage (après validation) | **ui-ux-pro-max** : `python .github/skills/ui-ux-pro-max/scripts/search.py "<type de produit> <secteur> <mots-clés>" --design-system -p "<Nom>"` (si Python est absent : lire `data/styles.csv`, `data/colors.csv`, `data/typography.csv`). En tirer la proposition de style, palette et typographie, adaptée aux contraintes du § 1, puis écrire `DESIGN.md` (jetons, typographie, rayons, ombres, mouvement, composants) et `PRODUCT.md` (utilisateurs, objectif, ton) à la racine, et reporter les jetons dans `src/styles/tokens.css`. |
| Tâche S11 (socle visuel) | **impeccable** (`reference/new-work.md`, `reference/craft-floor.md`, `reference/visualize.md`, `reference/animate.md`) + **motion-design** (`patterns/`, `director/decision-framework.md`) + **ui-ux-pro-max** (`data/charts.csv`, `references/quick-reference.md`). |
| Chaque nouvel écran (Fxx) | Relire `reference/craft-floor.md` d'impeccable juste avant d'éditer l'interface ; composer `@core/ui` ; checklist « pré-livraison » de `ui-ux-pro-max/references/pro-rules.md`. |
| Fin de chaque lot (passe de design, **agent Designer, Opus**) | **impeccable** : `reference/critique.md` puis `reference/polish.md` sur les écrans du lot, `reference/audit.md` (accessibilité, performance, responsive). Corrections faites dans le lot, notées dans le compte rendu. |
| Z01 (finitions, **agent Designer, Opus**) | **impeccable** `audit` + `polish` sur toute l'application ; **motion-design** `director/choreography.md` pour l'homogénéité des animations. |

**impeccable sans lanceur** : son lanceur (qui télécharge un exécutable) a été retiré de ce dépôt. Applique directement le comportement « Launcher unavailable » du skill : lire `PRODUCT.md`, `DESIGN.md` et les fichiers `reference/*.md` utiles, sans exécuter de binaire.

## 3. Catalogue visuel (précodé dans le socle, montré dans `#/vitrine` en développement : `npm run dev`)

Avant de créer un composant, vérifie qu'il n'existe pas déjà (`src/core/ui`, `src/core/ui/graphiques`, `src/core/motion`, voir `plan/socle/S11-interface-premium.md`). Vues métier précodées en plus du tableau : tableau paginé, assistant, historique de fiche, kanban, calendrier mensuel, centre de notifications ; depuis la v18 : `Gantt` (planning d'objets ou de personnes), `GrilleCharge` (personne × semaine, occupation colorée), `FeuilleTemps` (saisie par demi-journée), `Onglets` (fiche à onglets avec compteurs), `ZoneTexte`, `Meteo` (pastille d'état vert, orange, rouge), `ListeAlertes` (alertes triées par gravité, onglets par catégorie), formats `formaterEuros`, `formaterDate`, `formaterPourcent`.

**Ce catalogue est un point de départ, pas une liste fermée.** Si aucun composant ne convient, ou si l'utilisateur en demande un autre (frise, carte, organigramme, galerie, signature…), crée-le avec la stack en place (React, Tailwind, framer-motion, Recharts) : réutilisable par plusieurs modules → `src/core/ui` (test à côté, export dans `index.ts`, ajout dans la vitrine) ; propre à un module → `src/modules/<id>/ui`. Il respecte les critères du §4 (jetons de thème, accessibilité, mouvement réduit). Une nouvelle bibliothèque npm reste possible mais passe par le verrou des garde-fous (validation humaine), une justification dans `docs/DECISIONS.md`, la compatibilité avec la variante (V1 : tout dans le fichier unique, aucune ressource en ligne) et le budget de taille du fichier livré.

| Famille | Contenu |
|---|---|
| Boutons et actions | Primaire, secondaire, fantôme, danger, icône seule (avec `aria-label`) ; états survol, appui (échelle 0,98), focus, chargement (spinner), succès (coche animée), désactivé ; groupe de boutons ; menu d'actions |
| Saisie | Champs avec libellé visible, aide, erreur sous le champ ; sélection, multi-sélection à puces, date (saisie jj/mm/aaaa et calendrier, version compacte pour les filtres), nombre (virgule française), zone de texte, interrupteur, curseur ; feuille de temps ; validation au fil de la saisie |
| Retours | Toasts avec « Annuler », bandeaux, squelettes de chargement (pas de page blanche), états vides illustrés (SVG), confirmations |
| Données | Tableau dense avec tri, colonnes figées, sélection ; cartes KPI avec compteur animé, tendance et mini-courbe (sparkline) ; badges de statut ; avatars ; barres et anneaux de progression |
| Graphiques (Recharts, thémés par jetons) | Courbes et aires, barres groupées et empilées, anneau, jauge, entonnoir, burndown / burnup, radar, carte de chaleur, sparklines ; info-bulle soignée, légende cliquable, clic = liste filtrée, animation d'entrée, état vide, rendu correct en thème sombre et en impression |
| Navigation | Menu latéral repliable, fil d'Ariane, onglets animés (indicateur partagé `layoutId`), palette Ctrl+K |
| Mouvement | Transitions de page (fondu + léger glissé), apparition en cascade, éléments partagés entre liste et fiche, glisser-déposer avec ombre et inclinaison légère, compteurs, réorganisation animée des listes |
| Fonds animés | `FondAnime` avec 3 variantes : **aurore** (dégradés en mouvement lent, CSS), **constellation** (points reliés, canvas léger), **grille** (lignes qui ondulent, SVG). Réservés à la connexion, l'accueil, les états vides et le mode présentation. Pause quand l'onglet est masqué, ≤ 30 images/s, image fixe si `prefers-reduced-motion`, désactivables dans les préférences, jamais derrière un tableau de données. |
| Thèmes | Clair, sombre, respect du réglage système, bascule animée |

## 4. Critères de qualité visuelle (vérifiés à chaque passe de design)

- Hiérarchie lisible en 3 secondes : un titre, une action principale par écran, le reste en retrait.
- Rythme d'espacement sur l'échelle de `DESIGN.md` (4/8 px), alignements nets, chiffres en police tabulaire.
- Durées : micro-interactions 120–200 ms, transitions 200–300 ms, entrées en cascade ≤ 450 ms au total, graphiques ≤ 700 ms ; courbes d'accélération de `DESIGN.md` (pas de `linear` sauf boucles).
- Aucun effet gratuit : chaque animation explique un changement d'état, guide l'œil ou confirme une action.
- Performance : pas de saccade en défilement d'une liste de 1 000 lignes ; fonds animés < 5 % de CPU sur un poste de bureau.
- Captures de la vitrine en clair et en sombre jointes au compte rendu de lot (Playwright `page.screenshot`), pour relecture humaine.

## 5. Téléphone et tablette (v24.1, v24.2 ; vérifié en fin de lot par `tests/e2e/lot/mobile.lot.spec.ts`)

Chaque écran reste lisible et utilisable à **320 px** (téléphone), **768 px** (tablette en portrait) et **1024 px** (tablette en paysage, menu latéral), même si le cadrage dit « sur PC » : un zoom à 400 % donne la même largeur (RGAA 10.11, WCAG 1.4.10).

**Coquille (socle, à ne pas refaire dans un module).** Seuil unique `SEUIL_BUREAU_PX` (1024 px) dans `src/core/app/seuils.ts`, repris par Tailwind (écran `bureau:`, `@media screen(bureau)` dans `socle.css`) et par `useEcranLarge()`. À partir du seuil : menu latéral réductible. En dessous : barre d'en-tête fixe (bouton « Menu », logo, nom, actions des modules comme la cloche, cibles de 44 px) et menu complet dans un tiroir à gauche (tout l'écran sur téléphone, 320 px sur tablette ; Échap, clic sur le fond ou choix d'une page le ferment ; focus piégé puis rendu ; page bloquée dessous). Une action de module (`actionCoquille`) apparaît dans la barre d'en-tête : rien à prévoir de plus.

| Règle | Comment |
|---|---|
| Pas de défilement horizontal de la page | Seul un tableau ou un Kanban défile, dans son conteneur (`Table` le fait) ; jamais la page |
| Grilles qui passent à une colonne | `grid-cols-[minmax(0,1fr)] md:grid-cols-3` (une colonne qui peut rétrécir : un champ de formulaire n'impose pas sa largeur), ou `grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))]` (le `min(…,100%)` évite qu'une colonne de 220 px déborde d'un écran plus étroit) ; jamais `grid-cols-2`, `-3` ou `-4` sans préfixe, ni `grid` avec un seul `md:grid-cols-N` (sa colonne implicite prend la largeur du plus long contenu) |
| Liste de définitions | `grid-cols-[auto_minmax(0,1fr)]`, pas `[auto_1fr]` |
| Aucun texte qui déborde de sa boîte | `KpiCard` : libellé qui passe à la ligne, valeur insécable (« 300 000 € » ne se coupe jamais) qui ne rapetisse que si sa longueur l'exige ; ailleurs `min-w-0` et `[overflow-wrap:anywhere]` ; une coupure voulue se fait avec `truncate` ; une boîte `overflow-hidden` ne cache pas un débordement au test |
| Liste dense | `Table` : colonne `souple` (part de la place libre) dont le texte est un `TexteSouple` (largeur minimale, points de suspension), `serree` pour un espacement de 8 px |
| Rangées texte + bouton | Le texte garde une base (`basis-48`) pour que le bouton passe à la ligne au lieu de l'écraser (`Banner` le fait) |
| Cibles tactiles | 24 × 24 px au moins, ou assez d'espace autour (WCAG 2.5.8) : signalé par le test, à corriger à la passe de design ; 44 px dans la barre d'en-tête et le tiroir |
| Marges des tests de mise en page | Un test « sans débordement » d'une zone précise garde une marge d'au moins 32 px : à 0 px près, une barre de défilement ou une police de secours suffit à le faire tomber (leçon remontée, v24.1) |

Le test mesure en mouvement réduit (valeurs finales), aux trois largeurs, les écrans sans paramètre, le tiroir ouvert et l'écran de connexion ; il vérifie aussi le tiroir (page choisie, Échap, focus rendu) à 320 et 768 px. Fiches, fenêtres et formulaires ouverts sont à vérifier à la main pendant la passe de design. Rapport détaillé : `reports/mobile.json`.
