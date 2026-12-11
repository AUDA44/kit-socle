# S14 · Décors animés des thèmes

**Lot** : 0 · Socle (après S13 ; s'appuie sur `FondAnime` de S11 et `DecorTheme` de S12)

## Objectif

Donner vie aux thèmes du catalogue : chaque thème qui a un décor l'affiche derrière le contenu, en `transform` et `opacity` seulement, sans gêner la lecture ni la performance. Les décors se coupent seuls (onglet masqué, mouvement réduit, mode éco, option « décors » désactivée).

## À lire avant de coder

- docs/socle/THEMES.md et plan/socle/S13-catalogue-themes.md
- src/core/themes/DecorTheme.tsx, `appliquer.ts` (attributs `data-animation`, `data-effet`, `data-decor`), `catalogue.genere.ts` (champs `animation` et `effet`)
- plan/socle/S11-interface-premium.md (`FondAnime` : pause onglet masqué, ≤ 30 images/s) et `.github/skills/interface-socle/SKILL.md` (§ 1 Mouvement)
- La référence `docs/references/glassy-themes-v2.html` (**environ 770 Ko : ne l'ouvrir qu'avec `grep -n` puis `sed -n 'début,finp'`, jamais en entier**) :
  - CSS des décors : lignes 8160-8335 (`/* DÉCORS */`, décors génériques, météo, heure, événements)
  - JS des décors génériques : lignes 9840-10030 (objet `DECORS`, aides `parts`, `between`, `pos`, `twinkles`)
  - JS des décors de fête : `buildSnow` (9416), `buildHearts` (9427), `buildHalloween` (9788), `buildClimat` (9800), `buildBlackFriday` (9813)
  - Pause et économie : `is-paused` (8792 et 10830), `off-screen` (8794 et 10836)

## Inventaire des décors

Les variables CSS sont déjà dans les CSS de thème (`src/styles/themes/<id>.css`). Dans la référence, `--c1` à `--c4` s'appellent `--chart-1` à `--chart-4` dans le socle.

| Décor (`data-animation`) | Thèmes | Implémentation de référence (grep) | Variables CSS | Mouvement |
|---|---|---|---|---|
| `golddust` | Onyx & Or | `golddust:` (9922) → `twinkles(28, 11, …)` ; `.dot`, `.tw`, `@keyframes twinkle` (8214-8216) | `--chart-1` (or) | `opacity` |
| `stardust` | Heure · Nuit | `stardust:` (9923) → `twinkles(80, 13, 'var(--star)')` | `--star` | `opacity` |
| `sunrays` | Heure · Aube, Jour, Crépuscule ; Météo · Soleil | `sunrays:` (9964) ; `.sunrays`, `@keyframes spin` (8318-8319) | `--spot` | `transform: rotate` |
| `rain` | Météo · Pluie | `rain:` (9965) ; `.drop`, `@keyframes rainFall` (8320-8321) | `--rain` | `transform` |
| `storm` | Météo · Orage | `storm:` (9970) = `rain` + `.flash` (8322-8323) | `--rain` | `transform`, `opacity` (éclair) |
| `snowgen` | Météo · Neige | `snowgen:` (9971) ; `.flake`, `@keyframes snowfall` (8166, 8207) | `--flake`, `--flake-glow` | `transform`, `opacity` |
| `fogdrift` | Météo · Brouillard | `fogdrift:` (9977) ; `.fog`, `@keyframes fogDrift` (8191) | `--fog` | `transform` |
| `spotlight` | Été | `spotlight:` (9925) ; `.spot`, `@keyframes spotMove` (8241-8242) | `--spot` | `transform: translate` |
| `petals` | Printemps | `petals:` (9916) ; `.pfall`, `@keyframes petalFall` (8229-8231) | `--chart-1`, `--chart-2` | `transform` |
| `notes` | Fête de la musique | `notes:` (9993) ; `.rise`, `@keyframes riseSway` (8324-8326) | `--chart-1` à `--chart-3` | `transform`, `opacity` |
| `clover` | Saint-Patrick | `clover:` (10001) ; réutilise `.pfall` | `--chart-1`, `--chart-4` | `transform` |
| `hearts` | Saint-Valentin | `buildHearts` (9427) ; `.heart`, `@keyframes heartRise` (8169, 8209) ; logo `beat` (8170) | `--heart` | `transform`, `opacity` |
| `halloween` | Halloween | `buildHalloween` (9788) ; `.moon`, `.bat`, `.fog`, `@keyframes batFly`, `flap`, `fogDrift` (8187-8191) | `--moon`, `--moon-glow`, `--bat`, `--fog` | `transform` |
| `climat` | Climat (COP31) | `buildClimat` (9800) ; `.leaf`, `.bubble`, `@keyframes leafFall`, `bubbleRise` (8193-8194) | `--leaf`, `--leaf2`, `--bubble` | `transform`, `opacity` |
| `blackfriday` | Black Friday | `buildBlackFriday` (9813) ; `.tagw`, `.promo`, `@keyframes tagFloat`, `flicker` (8196-8197, 8204-8205) | `--tag`, `--tag2` | `transform`, `opacity` |
| `snow` | Noël | `buildSnow` (9416) ; `.flake`, `.bigflake`, `.drift` (8164-8168) | `--flake`, `--flake-glow`, `--big-flake` | `transform`, `opacity` |
| effet `sheen` | Onyx & Or, Platine | `[data-fx="sheen"] .glass::after` et `@keyframes sheen` (8234-8238) | `--sheen` | `transform: translateX` |

Les cinq thèmes de fête (`valentin`, `halloween`, `climat`, `blackfriday`, `noel`) reçoivent leur décor par la table `DECORS_DE_FETE` de `tools/importer-themes.mjs` (déjà faite : `hearts`, `halloween`, `climat`, `blackfriday`, `snow`). Le décor `snow` correspond à `buildSnow` dans la référence.

## À corriger en portant (règles du socle)

La référence ne respecte pas toutes les contraintes du socle. Ne pas copier ces points tels quels :

| Dans la référence | Dans le socle |
|---|---|
| `filter: blur(…)` sur `.fog` (8191), `.aurora`, `.ray` | Flou interdit hors `.surface`. Remplacer par un `radial-gradient` doux déjà flou, sans `filter`. |
| `flicker` anime `filter: brightness` (Black Friday, 8197) | Animer `opacity` seulement. |
| `will-change` absent, éléments en `position: absolute` avec `top`/`left` animés par endroits | Positions fixées une fois ; seuls `transform` et `opacity` bougent ; `will-change: transform` posé seulement pendant l'animation. |
| Éléments créés par innerHTML à partir d'un générateur pseudo-aléatoire (`rng(seed)`) | Composant React ; générateur à graine fixe (même rendu à chaque chargement, captures stables). |
| Polices Google (`font:` dans le registre) | Déjà remplacées par `@fontsource` (S13). |

## Livrables

- `src/core/themes/decors/` : un composant React par décor (`GoldDust`, `StarDust`, `SunRays`, `Rain`, `Storm`, `SnowGen`, `FogDrift`, `Spotlight`, `Petals`, `Notes`, `Clover`, `Hearts`, `Halloween`, `Climat`, `BlackFriday`, `Snow`), des aides communes (`alea.ts` générateur à graine, `Particules.tsx`), un registre `DECORS` (clé `data-animation` → composant) et `decors.css`
- `DecorTheme` (S12) étendu : lit `data-animation` sur `<html>`, charge le composant correspondant en chargement différé (`React.lazy`), garde les halos pour `data-decor='halos'`. Le fichier unique reste hors ligne : pas de chunk distant, le build mono-fichier inline le tout
- Effet `sheen` : règle CSS sur `[data-effet='sheen'] .surface::after` (bande en dégradé, `transform: translateX`, 6 à 8 s, décalage par carte), sans `overflow: hidden` sur les menus déroulants (le reflet est tracé dans un pseudo-élément découpé par `clip-path`)
- Pictogramme de saison dans le logo (battement du cœur de Saint-Valentin, `beat`, 8170) en `transform: scale`
- Contrôle `useDecorActif()` : vrai seulement si `data-decor` n'est pas `aucun`, si le mouvement n'est pas coupé, si la transparence n'est pas réduite à l'extrême et si le mode éco ne l'a pas désactivé (voir S15)
- Page `#/vitrine` : section « Décors » qui montre chaque décor sur son thème, avec un bouton pause

## Budget de performance

| Règle | Valeur | Vérification |
|---|---|---|
| Propriétés animées | `transform` et `opacity` seulement | Test CSS : aucune `@keyframes` des décors ne contient autre chose |
| Cadence | ≤ 30 images/s (étapes `steps()` ou durées longues, pas d'animation JS par image) | Mesure Playwright (`requestAnimationFrame`) |
| Coût | < 5 % de CPU sur poste de bureau, 60 à 80 éléments animés au plus par décor | Profil noté dans le compte rendu |
| Onglet masqué ou fenêtre inactive | `animation-play-state: paused` (classe `is-paused` sur `<html>`, écoute de `visibilitychange`, `blur`, `focus`) | Test E2E |
| Hors écran | Éléments figés via `IntersectionObserver` (classe `off-screen`) | Test unitaire |
| Mouvement réduit (`prefers-reduced-motion` ou réglage « coupé ») | Image fixe : aucune animation, motifs visibles | Test E2E avec émulation |
| Mode éco | Décors lourds (`rain`, `storm`, `snowgen`, `snow`, `fogdrift`) réduits de moitié ou figés | Test unitaire |
| Lisibilité | Calque `pointer-events: none`, `z-index: 0`, `aria-hidden`, opacité plafonnée pour garder le contraste AA du texte | Test de contraste sur captures |
| Impression | Décors masqués | `@media print` |

## Critères d'acceptation

- [ ] Les 16 décors et l'effet `sheen` s'affichent sur leurs thèmes, en clair et en sombre (captures)
- [ ] `catalogue.genere.ts` donne une `animation` aux 5 thèmes de fête, et le diff de l'import est relu
- [ ] Chaque décor n'utilise que les variables listées ci-dessus et `--chart-*` ; aucune couleur en dur (`rg "#[0-9a-fA-F]{3,6}" src/core/themes/decors` ne renvoie rien)
- [ ] Aucun `filter`, `backdrop-filter` ni `box-shadow` animé dans les décors ; le flou reste réservé à `.surface`
- [ ] Onglet masqué : toutes les animations sont en pause (propriété calculée `animation-play-state`)
- [ ] `prefers-reduced-motion: reduce` et mouvement « coupé » : plus aucune animation de décor, le décor reste visible en image fixe
- [ ] Option « décors » désactivée par l'administrateur (S16) ou l'utilisateur : aucun décor, halos compris
- [ ] Texte et tableaux restent au contraste AA par-dessus chaque décor
- [ ] Changer de thème démonte l'ancien décor (pas d'accumulation de nœuds dans le DOM)
- [ ] Les variantes `heure-*` et `meteo-*` changent de décor quand la phase change (sans recharger)
- [ ] `npm run build` : aucun appel réseau ni chunk externe dans `dist/`
- [ ] `npm run check:all` vert

## Tests

- Vitest : table `DECORS` complète (chaque `animation` du registre a un composant), générateur à graine stable, `useDecorActif` selon les attributs, absence de propriétés interdites dans `decors.css`
- Playwright : capture de chaque décor sur son thème (clair + sombre) ; `emulateMedia({ reducedMotion: 'reduce' })` puis vérification de `animation-name: none` ; onglet masqué simulé (`document.hidden`) ; mesure du nombre d'images par seconde pendant 3 s

## Fin de tâche

Cocher S14 dans `plan/PROGRESS.md`, joindre les captures et le profil de performance au compte rendu, vérifier que tous les thèmes × clair/sombre sont relus, `npm run check:all` vert, commit `S14: Décors animés`, tâche suivante.
