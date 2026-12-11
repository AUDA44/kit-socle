# Thèmes de l'application

Le socle livre un **système de thèmes** : deux thèmes d'origine, **Classique** (style d'origine, inchangé) et **Glassy** (glassmorphism), plus un **catalogue importé** de la référence Glassy v2 (voir « Catalogue »). Chaque thème existe en **clair et sombre**.

**Qui choisit quoi.** L'**administrateur** fixe le thème par défaut et la liste des thèmes autorisés (Administration › Apparence, droit `admin.apparence`). **Chaque utilisateur** choisit ensuite son thème dans cette liste (panneau Apparence). Un utilisateur qui n'a rien choisi, ou dont le thème n'est plus autorisé, voit le thème par défaut. D'autres thèmes s'ajoutent sans toucher aux modules.

## Principe

| Élément | Où | Rôle |
|---|---|---|
| Attributs sur `<html>` | `data-theme`, `data-mode`, `data-decor`, `data-animation`, `data-effet`, `data-transparence` | Posés par `appliquerApparence()` (`src/core/themes`). `data-theme` porte la variante CSS (par exemple `heure-nuit`) |
| Variables du thème | `src/styles/themes/<id>.css` | Contrat `VARIABLES_THEME` (propres au mode : couleurs, surfaces, ombres, champs, statuts, graphiques, halos) définies pour `[data-theme='<id>']` (clair) et `[data-theme='<id>'][data-mode='sombre']`, et `VARIABLES_THEME_COMMUNES` (polices, flou, rayons, `--nav-bar`, `--accent-glow`) définies une fois dans le bloc clair |
| Règles communes | `src/styles/themes/commun.css` | Classes `.surface`, `.surface-plate`, `.champ`, repli sans `backdrop-filter`, transparence réduite, halos, impression |
| Registre | `src/core/themes/registre.ts` (+ `catalogue.genere.ts`) | Liste des thèmes (nom, catégorie, pastilles, décor, effet, aperçu, saison), paramètres d'apparence (schéma Zod), droit `admin.apparence` |
| Thèmes intelligents | `src/core/themes/dynamique.ts` | Heure, météo, saison (voir plus bas) |
| Polices | `src/styles/fonts.ts` | Polices `@fontsource` embarquées, sous-ensemble latin ; aucune police distante |
| Décor | `DecorTheme` et `src/core/themes/decors/` | Halos fixes et décor animé (S14) derrière le contenu, seulement si le thème en déclare ; `transform` et `opacity` seulement |
| Paramètres de l'application | Collection `parametres`, document `apparence` (via le `Depot`) | Thème par défaut `theme`, liste `themesAutorises`, `mode` (`utilisateur` / `clair` / `sombre`), `saisonsAuto`, `decor`, `transparenceReduite`… — écriture réservée au droit `admin.apparence`, journalisée |
| Préférences de l'utilisateur | Collection `preferences` (S16) | Thème choisi dans la liste autorisée, mode, favoris, dérogation de saison, météo, effets |

Les composants n'écrivent **jamais** de fond, bordure, ombre, rayon ou flou en dur : ils utilisent les variables (`var(--surface)`…) ou les classes `.surface` (surfaces principales : cartes, menu, en-tête, popovers, dialogues, toasts), `.surface-plate` (éléments répétés : lignes, cartes de kanban, barres de Gantt — **jamais de flou**) et `.champ` (champs, boutons secondaires).

## Catalogue

Vingt thèmes sont proposables, onze sont actifs par défaut. Les thèmes de saison sont désactivés : l'administrateur les autorise. Les variantes `heure-*` et `meteo-*` sont internes (masquées).

| Thème | Catégorie | Actif par défaut | Décor |
|---|---|---|---|
| Classique | Essentiels | oui | aucun |
| Glassy | Essentiels | oui | halos |
| Agrume | Essentiels | oui | halos |
| Ardoise | Essentiels | oui | halos |
| Onyx & Or | Premium | oui | paillettes dorées (`golddust`), reflet (`sheen`) |
| Platine | Premium | oui | reflet (`sheen`) |
| Contraste élevé | Accessibilité | oui | halos |
| Daltonisme | Accessibilité | oui | halos |
| Basse lumière | Accessibilité | oui | halos |
| Heure du jour | Intelligents | oui | rayons (`sunrays`) à l'aube, le jour et au crépuscule ; poussière d'étoiles (`stardust`) la nuit |
| Météo | Intelligents | oui | rayons (`sunrays`), pluie (`rain`), neige (`snowgen`), brume (`fogdrift`), orage (`storm`) |
| Saint-Valentin | Saisons et fêtes | non | cœurs (`hearts`) |
| Saint-Patrick | Saisons et fêtes | non | trèfles (`clover`) |
| Printemps | Saisons et fêtes | non | pétales (`petals`) |
| Fête de la musique | Saisons et fêtes | non | notes (`notes`) |
| Été | Saisons et fêtes | non | projecteur (`spotlight`) |
| Halloween | Saisons et fêtes | non | lune, chauves-souris, brume (`halloween`) |
| Climat (COP31) | Saisons et fêtes | non | feuilles et bulles (`climat`) |
| Black Friday | Saisons et fêtes | non | étiquettes promo (`blackfriday`) |
| Noël | Saisons et fêtes | non | flocons et congères (`snow`) |

Périodes de saison : Saint-Valentin 1er-14 févr. ; Saint-Patrick 14-17 mars ; Printemps 20 mars-10 avr. ; Fête de la musique 19-21 juin ; Été 1er juil.-31 août ; Halloween 20-31 oct. ; Climat 9-20 nov. ; Black Friday 21-30 nov. ; Noël 1er déc.-6 janv. Les décors sont animés par la tâche S14 ; les cinq derniers sont rattachés à leur thème par l'importeur.

## Ajouter un thème

### Voie automatique (thème de la référence Glassy v2)

1. Ajouter l'identifiant du thème dans `SELECTION` de `tools/importer-themes.mjs` (liste `actifs`, ou `saisons` pour un thème désactivé par défaut). Le thème doit exister dans le registre de `docs/references/glassy-themes-v2.html` (rechercher `{ id: '<id>'` avec `grep -n`, la référence est très volumineuse : ne pas l'ouvrir en entier). Un thème dynamique ajoute aussi ses variantes dans `DYNAMIQUES`.
2. Lancer `npm run themes:importer`. Le script écrit `src/styles/themes/<id>.css`, `catalogue.genere.css` et `src/core/themes/catalogue.genere.ts` (ne pas les modifier à la main).
3. Si le thème a un décor ou une police nouvelle, vérifier que le décor existe dans `src/core/themes/decors/` et que la police est dans `src/styles/fonts.ts` (ajouter le paquet `@fontsource/<nom>` figé dans `package.json`).
4. Lancer `npm run check` : le test refuse un thème incomplet, une police non embarquée, un contraste insuffisant.

### Voie manuelle

1. Créer `src/styles/themes/<id>.css` qui définit **toutes** les variables de `VARIABLES_THEME` pour le mode clair et le mode sombre, et celles de `VARIABLES_THEME_COMMUNES` pour le mode clair.
2. L'importer dans `src/styles/tokens.css`.
3. Ajouter son entrée dans `THEMES_SOCLE` (`src/core/themes/registre.ts`) : nom, catégorie, description, pastilles, décor, aperçu clair et sombre.
4. Lancer `npm run check`.

Dans les deux cas, le thème apparaît automatiquement dans Administration › Apparence (où l'administrateur l'autorise), dans le panneau Apparence des utilisateurs et dans la vitrine `#/vitrine`. Un thème créé dans l'application par l'administrateur (S17) n'a pas besoin de rebuild.

## Thèmes intelligents

Trois mécanismes choisissent le thème à la place de l'utilisateur. Ordre de résolution (`themeEffectif`) : thème de l'utilisateur, ou thème par défaut → thème de saison → variante heure ou météo.

### Heure du jour

Le thème « Heure du jour » choisit une variante selon l'heure locale, réévaluée **chaque minute** et au retour sur l'onglet. La variante impose aussi le mode, sauf si l'administrateur le verrouille.

| Phase | Heures | Variante | Mode |
|---|---|---|---|
| Aube | 5 h à 8 h | `heure-aube` | clair |
| Jour | 8 h à 18 h | `heure-jour` | clair |
| Crépuscule | 18 h à 21 h | `heure-crepuscule` | sombre |
| Nuit | 21 h à 5 h | `heure-nuit` | sombre |

### Météo

Le thème « Météo » prend l'une des variantes `meteo-soleil`, `-pluie`, `-neige`, `-brouillard`, `-orage`. La météo réelle vient d'Open-Meteo (`api.open-meteo.com`, code météo converti par `meteoDepuisCodeWmo`), pour une ville choisie, mise à jour toutes les 30 minutes. **Ce thème est le seul appel réseau de l'application**, et seulement si l'administrateur l'autorise (réglage « Météo » : manuel, automatique ou masquée). Sans réseau, ou en mode manuel, l'utilisateur choisit à la main une des cinq météos ; en mode masqué, le thème n'est pas proposé.

### Saisons et dérogation

Si l'administrateur active les saisons automatiques et autorise le thème de saison, ce thème s'applique pendant sa période (bornes incluses, Noël à cheval sur deux années). `saisonCourante` renvoie le thème et une **clé de saison** propre à chaque occurrence (`noel-2026`). Si l'utilisateur choisit un autre thème pendant la saison, la clé est enregistrée dans ses préférences (**dérogation**) : la saison ne s'impose plus jusqu'à sa fin, puis revient à l'occurrence suivante (`noel-2027`). Un bouton « Reprendre le thème de saison » annule la dérogation.

## Thème Glassy — valeurs

| | Sombre | Clair |
|---|---|---|
| Fond | `#0A0E1F` | `#EDEFF7` |
| Halos (flou 120 px, fixes, `pointer-events: none`) | primaire 50 %, `#23A99B` 35 %, `#D4628F` 28 % | primaire 35 %, `#23A99B` 28 %, `#D4628F` 22 % |
| Surfaces | fond `rgba(255,255,255,0.07)`, bordure `rgba(255,255,255,0.16)`, `blur(22px)`, ombre `0 10px 40px rgba(0,0,0,0.25)` + `inset 0 1px 0 rgba(255,255,255,0.12)`, rayon 20 px | fond `rgba(255,255,255,0.55)`, bordure `rgba(255,255,255,0.85)`, `blur(22px)`, ombre `0 10px 40px rgba(31,38,80,0.12)`, rayon 20 px |
| Texte / secondaire | `#F4F5FB` / `rgba(244,245,251,0.72)` | `#141833` / `rgba(20,24,51,0.68)` |
| Champs, boutons secondaires | fond `rgba(255,255,255,0.08)`, bordure `rgba(255,255,255,0.18)` | fond `rgba(255,255,255,0.70)`, bordure `rgba(20,24,51,0.14)` *(complément)* |
| Positif / négatif | `#6FEBB4` / `#FF9B9B` | `#0B7A4F` / `#B42F2F` |
| Repli sans `backdrop-filter` ou transparence réduite | `rgba(20,25,48,0.94)` *(complément)* | `rgba(255,255,255,0.92)` *(complément)* |
| Éléments répétés (`.surface-plate`, sans flou) | `rgba(255,255,255,0.05)` *(complément)* | `rgba(255,255,255,0.62)` *(complément)* |

Couleur primaire et police : celles du socle (`#4F46E5` en clair, `#818CF8` en sombre ; IBM Plex Sans). Les valeurs marquées *(complément)* ne figuraient pas dans la demande initiale et peuvent être ajustées.

## Règles d'accessibilité et de performance

- `prefers-reduced-transparency: reduce` sur le poste, ou option « Réduire la transparence pour tous » : surfaces opaques et halos masqués.
- `backdrop-filter` uniquement sur `.surface` ; pas de flou empilé inutile (un popover en verre au-dessus d'une carte en verre reste acceptable, pas au-delà).
- Impression : toujours sur fond blanc, sans halos ni flou.
- Contraste AA vérifié dans chaque thème × clair / sombre (tests de S11 à S13 et du créateur S17).
- Animations (décors, effets, menus) : `transform` et `opacity` seulement, en pause quand l'onglet est masqué, coupées par `prefers-reduced-motion`, par le réglage « mouvement » et par le mode éco ; budget de S14 (≤ 30 images/s, < 5 % de CPU).
- Fichier hors ligne : polices embarquées, aucune ressource distante ; seule la météo en mode automatique appelle `api.open-meteo.com`.
