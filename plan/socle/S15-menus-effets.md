# S15 · Menus et effets de surface

**Lot** : 0 · Socle (après S14)

## Objectif

Porter de la référence Glassy v2 les deux menus (classique et barre latérale repliable), la barre d'onglets mobile, les six rendus du verre, les réglages d'intensité et de rayon, les effets (grain, profondeur, reflet, onde au clic, halos vivants, liseré aurore, inclinaison, mise en avant), les trois préréglages, le mode éco et le réglage du mouvement. Tout fonctionne dans chaque thème × clair/sombre, hors ligne, sans casser un seul module.

## À lire avant de coder

- docs/socle/THEMES.md, plan/socle/S12-themes.md, plan/socle/S14-decors-animes.md
- plan/socle/S01-coquille-registre.md (coquille, registre des modules, bus d'événements) et `.github/skills/interface-socle/SKILL.md`
- `src/styles/themes/commun.css` (`.surface`, `.surface-plate`, `.champ`) et `src/core/themes/appliquer.ts`
- La référence `docs/references/glassy-themes-v2.html` (**environ 770 Ko : `grep -n` puis `sed -n 'début,finp'` uniquement**). Dans la référence, la classe `.glass` correspond à `.surface` du socle, `--glass` à `--surface`, `--glass-solid` à `--surface-opaque`, `--text` à `--ink`.

## Repères dans la référence

| Fonction | Où chercher (grep) | Lignes |
|---|---|---|
| Menu classique ou barre latérale | `data-menu`, `side-classic`, `sb-toggle` | 355 (choix mémorisé), 8808 (bascule CSS), 9190-9262 (HTML) |
| Barre latérale : repli, infobulles, recherche, arbre de projets | `sbToggle`, `sb-search`, `sbProjects`, `sb-tree`, `sb-hl` | CSS 8800-8890, HTML 9190-9262, JS 11781-11783 |
| Notifications, activité, messages | `notifList`, `LV.notes`, `data-nav="activity"`, `data-nav="messages"` | 9222-9229, 11567-11599 |
| Barre d'onglets mobile et panneau du bas | `tabbar`, `tbMore`, `tb-scrim`, `sheet-open` | CSS 8906-8938, HTML 9268-9275 |
| Rendus du verre | `data-glass`, `data-set-glass`, `render-grid` | CSS 8602-8720, sélecteur 9097-9104 |
| Rayon | `radiusInt`, `applyRadius`, `data-radius` | 9105, 10745-10768 |
| Intensité du flou | `glassInt`, `--gi` | 8600, 9107, 10699 |
| Reflet lumineux au survol | `data-spec`, `specSwitch`, `--spec-ring` | 8508-8518, 9108, 10706 |
| Grain, profondeur | `grainSwitch`, `depthSwitch`, `.grain`, `--px` | 8610-8614, 9109-9110, 10705-10730 |
| Cinq effets | `data-fx5`, `data-e-ripple`, `-drift`, `-aurora`, `-tilt`, `-focus` | CSS 8620-8660, HTML 9112-9116, JS 10770-10825 |
| Préréglages | `PRESETS`, `data-fx-preset` | 9091-9096, 10775-10795 |
| Mode éco, pause, hors écran | `ecoSwitch`, `monitor`, `lighten`, `is-paused`, `off-screen` | 9118, 10828-10885 |
| Mouvement | `data-set-motion`, `data-motion`, `reduceMotion` | 9065-9067, 9646 |

## À corriger en portant (règles du socle)

| Dans la référence | Dans le socle |
|---|---|
| `backdrop-filter` sur `.tabbar` (8909) et d'autres éléments | Le flou reste sur `.surface` : la barre d'onglets et le panneau du bas deviennent des `.surface`. |
| `@property --holo` et `--ang` (liseré holographique et aurore) animent une propriété personnalisée | Remplacer par un pseudo-élément au `conic-gradient` qui tourne par `transform: rotate`. |
| `filter: saturate()` dans « mise en avant de la carte survolée » (8658) | `opacity` seulement. |
| Rendu « liquide » : `backdrop-filter: … url(#lgFilter)` (filtre SVG, 8602) | Posé sur `.surface` uniquement, avec le filtre SVG inline dans le HTML (aucun fichier externe). Hors Chromium ou si `@supports` échoue : repli sur le verre classique. |
| `.glass::after` en `overflow: hidden` pour le reflet (8234) | Le reflet est tracé par pseudo-élément et `clip-path`, jamais en `overflow: hidden` sur un menu ou un popover. |
| Réglages dans `localStorage` (`glassy-demo-*`) | Préférences utilisateur persistées par S16 (cache local seulement pour éviter le flash). |

## Livrables

**Menus**

- `src/core/shell` (coquille S01) : deux menus alimentés par le registre des modules, `data-menu='barre'` ou `'classique'` sur `<html>`
  - classique : menu vertical simple, en `.surface`
  - barre latérale repliable : bouton de repli (touche `[`), infobulles en mode replié, recherche de page (Ctrl+K ou Cmd+K), sections, entrée « Projets » avec arbre déroulant, pastilles de comptage (Messages, Notifications), pied avec utilisateur et bascule clair/sombre, état replié mémorisé
- Entrées **Notifications**, **Activité** et **Messages** : panneaux alimentés par le bus d'événements de S01 (jamais de données factices hors mode démo), pastille de non-lus, marquage « lu »
- Barre d'onglets mobile (≤ 720 px) : 4 entrées + « Plus » qui ouvre le menu en panneau du bas (poignée, voile, fermeture au geste et à Échap), zone sûre iOS, masquée pendant la présentation

**Rendus du verre** (`data-glass` sur `<html>`)

| Valeur | Rendu | Particularité |
|---|---|---|
| `classique` | Verre dépoli du thème | Défaut |
| `liquide` | Verre déformant, reflets internes | Chromium ; repli classique ailleurs |
| `holo` | Verre au liseré irisé qui tourne lentement | Mouvement coupé : liseré fixe |
| `mat` | Aplat opaque, sans flou, halos atténués | Équivalent de la transparence réduite |
| `argile` | Volumes doux, ombres internes, rayon 28 px | Impose son rayon |
| `brutal` | Bordure épaisse, ombre pleine décalée | Impose son rayon |

**Réglages**

- Intensité du flou : curseur 0 à 200 % (pas 10), variable `--gi` multipliée par le flou du thème ; 0 % équivaut à un fond opaque
- Rayon des cadres : curseur 0 à 40 px ou « selon le thème » ; texte d'aide quand Argile ou Néo-brutal imposent le leur
- Effets, tous désactivables : reflet lumineux au survol, grain, profondeur (halos qui suivent la souris ou le gyroscope), onde au clic, halos vivants, liseré aurore, inclinaison 3D (5° sur les KPI, 2° sur les grands panneaux, souris seulement), mise en avant de la carte survolée
- Préréglages

| Préréglage | Verre | Grain | Profondeur | Reflet | Onde | Halos vivants | Aurore | Inclinaison | Mise en avant |
|---|---|---|---|---|---|---|---|---|---|
| Sobre | classique | non | non | non | non | non | non | non | non |
| Équilibré | classique | non | non | oui | oui | non | non | non | non |
| Spectaculaire | liquide | oui | oui | oui | oui | oui | oui | oui | oui |

- **Mode éco** (« Économie automatique », actif par défaut) : si la cadence passe sous 40 images/s pendant 2 mesures consécutives, ou si l'appareil est modeste (`saveData`, ≤ 2 cœurs, ≤ 2 Go), les effets lourds (liquide, holo, grain, profondeur, halos vivants, aurore) se coupent seuls avec un message ; le choix manuel de l'utilisateur est respecté pour la session
- **Mouvement** : Auto (suit `prefers-reduced-motion`), Activé, Désactivé ; attribut `data-motion` ; coupe décors, effets, transitions de menu et ondes ; hook `useMouvementReduit` (S11) mis à jour
- Pause quand l'onglet ou la fenêtre est inactif (`is-paused`) et pour les cartes hors écran (`off-screen`)
- Page `#/vitrine` : sélecteur de rendu, curseurs et interrupteurs pour relire chaque composant

## Critères d'acceptation

- [ ] Le menu classique et la barre latérale affichent les mêmes modules, dans le même ordre, avec les mêmes droits
- [ ] Barre latérale : repli et dépli à la souris et au clavier, état conservé au rechargement, recherche filtrant les pages, arbre « Projets » déployable, infobulles en mode replié
- [ ] Notifications, Activité et Messages s'ouvrent, comptent les non-lus et les marquent lus ; zéro donnée inventée hors mode démo
- [ ] ≤ 720 px : barre d'onglets visible, menu en panneau du bas, aucun défilement horizontal, contenu jamais masqué (marge basse)
- [ ] Les six rendus du verre s'appliquent à tous les composants `@core/ui` sans style local
- [ ] `backdrop-filter` n'existe que sur `.surface` (`rg "backdrop-filter" src --glob '!src/styles/themes/commun.css'` ne renvoie que des exceptions documentées)
- [ ] Intensité à 0 % : surfaces opaques lisibles ; à 200 % : texte toujours au contraste AA
- [ ] Rayon réglé : cartes, panneaux, boutons et champs suivent ; Argile et Néo-brutal l'indiquent
- [ ] Les trois préréglages donnent exactement les valeurs du tableau ci-dessus, et le préréglage actif s'affiche s'il correspond
- [ ] Animations des effets : `transform` et `opacity` seulement ; aucune animation de `width`, `height`, `top`, `left`, `filter`, `box-shadow`
- [ ] Mouvement « désactivé » ou `prefers-reduced-motion` : plus aucun effet animé, plus d'onde, plus d'inclinaison
- [ ] Mode éco : simulé par une cadence basse, il coupe les effets lourds et affiche le message ; un effet réactivé à la main reste actif
- [ ] Onglet masqué : toutes les animations en pause
- [ ] Transparence réduite (poste ou administrateur) : surfaces opaques quel que soit le rendu
- [ ] Chaque combinaison thème × clair/sombre × rendu du verre est relue (captures de la vitrine)
- [ ] `npm run check:all` vert

## Tests

- Vitest : table des préréglages, détection du préréglage actif, calcul du mode éco (cadence simulée), valeurs de `--gi` et du rayon, attributs posés sur `<html>`, absence des propriétés interdites dans les CSS d'effets
- Playwright : bascule des deux menus, repli de la barre latérale puis rechargement, recherche de page, vue mobile 390 px (barre d'onglets, panneau du bas), un jeu de captures par rendu du verre sur 3 thèmes × clair/sombre, émulation du mouvement réduit, onglet masqué

## Fin de tâche

Cocher S15 dans `plan/PROGRESS.md`, joindre les captures au compte rendu, commit `S15: Menus et effets`, tâche suivante.
