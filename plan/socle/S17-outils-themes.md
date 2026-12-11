# S17 · Outils de thème : créateur, favoris, hasard, comparateur, diaporama, export

**Lot** : 0 · Socle (après S16)

## Objectif

Porter les outils de la référence autour des thèmes : un **créateur** réservé à l'administrateur (thème complet clair + sombre généré à partir de trois couleurs, appliqué sans rebuild), et pour tous les utilisateurs les **favoris**, le **thème au hasard**, le **comparateur A/B** à curseur, le **diaporama** des thèmes et l'**export des jetons** (CSS et JSON). Tout reste hors ligne.

## À lire avant de coder

- docs/socle/THEMES.md, plan/socle/S12-themes.md, S13, S14 (décors), S16 (schémas `parametresApparenceSchema.themesPersonnalises` et `preferencesApparenceSchema.favoris`)
- src/core/themes (`registre.ts`, `appliquer.ts`, `dynamique.ts`) et `src/styles/fonts.ts` (polices embarquées)
- La référence `docs/references/glassy-themes-v2.html` (**environ 770 Ko : `grep -n` puis `sed -n 'début,finp'` uniquement**) :

| Fonction | Où chercher (grep) | Lignes |
|---|---|---|
| Créateur : formulaire | `id="cName"`, `cc1`, `cFont`, `cRadius`, `cDecor`, `cSave`, `cLogo` | CSS 8299-8316, HTML 9028-9050 |
| Créateur : génération du thème | `window.GlassyCustom`, `palette`, `tokens`, `css`, `clean` | 216-300 |
| Créateur : lecture, aperçu, enregistrement | `readDef`, `fillCreator`, `preview`, `saveCustom`, `reloadCustom` | 10040-10095 |
| Palette extraite d'un logo (locale) | `extractPalette`, `cLogo` | 10096-10130 |
| Favoris et récents | `favs`, `toggleFav`, `recents`, `favBtn`, `syncFav` | 8994, 9478-9495, 10427 |
| Thème au hasard | `randomBtn` | 9015, 9763-9766 |
| Comparateur A/B | `cmp`, `cmpHandle`, `openCompare`, `setSplit`, `cmpSelA` | CSS 8536-8561, HTML 10268-10286, JS 10450-10520 |
| Diaporama | `showPlay`, `startShow`, `stopShow`, `showApply`, `show-bar` | CSS 8562-8578, HTML 10289-10300, JS 10552-10610 |
| Export des jetons | `exportTokens`, `readTokens`, `toToken`, `TOKEN_GROUPS`, `exportAll` | 9155-9156, 9595-9645 |

**Non repris** (hors périmètre V1, à noter dans `docs/DECISIONS.md`) : partage par lien `#t=…` et adresse d'image distante (`cShare`, `cUrl`) puisque l'application est un fichier hors ligne ; le kit d'intégration `.zip` et l'export de « prompt » de la référence. Le partage entre postes passe par le thème enregistré dans les paramètres et par l'export JSON.

## À corriger en portant (règles du socle)

| Dans la référence | Dans le socle |
|---|---|
| Polices du créateur chargées depuis Google Fonts (`GlassyFonts.loadFamily`), dont Space Grotesk et Abril Fatface | Uniquement des polices déjà dans `fonts.ts`. Remplacer Space Grotesk par Inter Tight, Abril Fatface par Bebas Neue. |
| Thèmes personnalisés dans `localStorage` du navigateur | Dans `parametres/apparence.themesPersonnalises` (S16), donc partagés par tous les postes et journalisés. |
| Comparateur en deux `iframe` qui rechargent la page entière | Deux conteneurs d'aperçu dans la même page, chacun portant `data-theme` et `data-mode` (les sélecteurs CSS des thèmes s'appliquent à tout élément), découpés par `clip-path` selon le curseur. Pas d'iframe, pas de second chargement. |
| Export qui change `data-theme` de `<html>` le temps de la lecture (clignote) | Lecture des valeurs dans un élément caché portant les attributs du thème à exporter. |
| Décor du créateur : `bubbles`, `beams`, `geo`, `confetti` | À porter en plus des décors de S14 dans `src/core/themes/decors/`, mêmes règles (`transform` et `opacity`). |
| `@property` animé, flou hors `.surface` | Voir S14 et S15. |

## Livrables

**Créateur de thème** (droit `admin.apparence`, onglet « Créer » du panneau Apparence)
- Formulaire : nom (40 caractères, sans `<` ni `>`), trois couleurs (`#RRGGBB`), police (liste fermée de paires corps / titre embarquées : Moderne, Élégante, Luxe, Affiche, Lisible, Technique, Classique), forme (douces, arrondies, carrées, ou rayon libre 0-40 px), décor (aucun ou un décor de S14 / S17), « Depuis un logo… » (palette extraite en local avec un canvas, rien n'est envoyé)
- `src/core/themes/createur.ts` : fonction pure `genererTheme(definition)` qui calcule la palette (accent le plus saturé, clair et foncé par luminosité, texte et accent corrigés pour le **contraste AA**) et produit **toutes** les variables de `VARIABLES_THEME` (clair et sombre) et de `VARIABLES_THEME_COMMUNES`, plus la `ThemeDefinition` (`categorie: 'Thèmes personnalisés'`, `masque: false`, `actifParDefaut: false`)
- `src/core/themes/themes-personnalises.ts` : validation stricte (`id` de forme `custom-[a-z0-9-]{1,60}`, couleurs en hexadécimal, police et décor dans les listes, aucune chaîne CSS libre), jusqu'à 20 thèmes, injection d'une feuille `<style id="themes-personnalises">` au démarrage et à chaque changement, **sans rebuild**
- Aperçu en direct pendant la saisie (conteneur isolé, session seulement), enregistrer, modifier, dupliquer, supprimer, case « Autorisé pour les utilisateurs » (alimente `themesAutorises`) ; un thème supprimé ou retiré renvoie ses utilisateurs au thème par défaut
- Journal : création, modification et suppression sont tracées avec l'auteur (comme S16)

**Favoris** : étoile sur chaque carte et dans l'en-tête du panneau ; catégorie « Favoris » ; stockés dans les préférences de l'utilisateur ; thèmes retirés ou non autorisés écartés automatiquement.

**Thème au hasard** : bouton « Au hasard » ; tire parmi les thèmes autorisés, ni masqués, ni dynamiques (Heure, Météo), ni le thème actuel ; annonce le thème obtenu (région `aria-live`), annulable en un clic.

**Comparateur A/B** : plein écran, deux sélecteurs groupés par catégorie, inversion A/B, clair / sombre, curseur `role="slider"` (souris, toucher, flèches, Début / Fin), étiquettes « A · nom » et « B · nom », « Appliquer B » (désactivé si B n'est pas autorisé), fermeture par Échap avec retour du focus. Aperçu = écran type (carte KPI, tableau, formulaire, graphique) construit avec `@core/ui`.

**Diaporama** : barre flottante (précédent, lecture / pause, suivant, « Garder », « Quitter »), 6 s par thème, barre de progression, parcourt les favoris s'il y en a au moins deux, sinon tous les thèmes autorisés non dynamiques ; mise en pause quand l'onglet est masqué ; avec mouvement réduit, changement sans transition ; « Quitter » restaure le thème d'origine ; **n'enregistre aucune dérogation de saison** ; annonce vocale du thème courant.

**Export des jetons** (tous les utilisateurs, thèmes qu'ils peuvent voir)
- JSON au format W3C Design Tokens (DTCG) : par thème, `clair` et `sombre`, groupes `color`, `opacity`, `effect`, `font`, `radius` ; types `color`, `dimension`, `fontFamily`, `fontWeight`, `number`
- CSS : un bloc `[data-theme='id']` et un bloc `[data-theme='id'][data-mode='sombre']` avec les variables de `VARIABLES_THEME` et `VARIABLES_THEME_COMMUNES`
- Boutons « Ce thème » et « Tous les thèmes » ; téléchargement hors ligne (`Blob`), nom du fichier `jetons-<id>.json` / `.css`

## Critères d'acceptation

- [ ] Un thème créé définit toutes les variables de `VARIABLES_THEME` en clair et en sombre et celles de `VARIABLES_THEME_COMMUNES` (même test que pour un thème importé)
- [ ] Texte principal / fond et texte / surface au contraste AA ≥ 4,5 pour **toute** combinaison de trois couleurs (test sur un jeu de couleurs extrêmes : noir, blanc, trois gris, jaune vif)
- [ ] Un thème enregistré par l'administrateur s'applique sur un autre poste sans rebuild ni rechargement du fichier ; il apparaît dans « Thèmes personnalisés » si autorisé
- [ ] Une entrée invalide (couleur, police, décor, `id`, nom avec balises) est refusée ; aucune injection CSS possible (test avec valeurs hostiles)
- [ ] Un utilisateur sans droit `admin.apparence` ne voit pas le créateur et ne peut pas écrire `themesPersonnalises`
- [ ] La police du créateur est toujours une police embarquée (test contre `fonts.ts`) ; aucune requête réseau
- [ ] Favoris : ajout, retrait, persistance après rechargement, catégorie « Favoris »
- [ ] Hasard : jamais un thème interdit, masqué ou dynamique ; jamais le thème courant (si une autre option existe)
- [ ] Comparateur : curseur à la souris, au toucher et au clavier ; aucun `iframe` ; fermeture rend le thème d'origine ; clair / sombre indépendant du poste
- [ ] Diaporama : pause onglet masqué, bouton Garder conserve le thème, Quitter restaure ; aucune dérogation de saison enregistrée
- [ ] Export : JSON valide DTCG, CSS rechargeable (réimporté dans une page vide, le thème s'affiche) ; valeurs identiques à celles du thème affiché
- [ ] Mouvement réduit : aucune transition du comparateur ni du diaporama
- [ ] Tout est relu dans les thèmes × clair/sombre, y compris un thème créé
- [ ] `npm run check:all` vert

## Tests

- Vitest : `genererTheme` (variables complètes, contraste AA sur un jeu de couleurs), validation (entrées hostiles), génération du CSS exporté, structure DTCG, tirage au hasard (exclusions), choix de la liste du diaporama, limite de 20 thèmes
- Playwright : l'administrateur crée un thème, un second poste l'applique après rechargement ; refus pour un contributeur ; comparateur (clavier et toucher) ; diaporama avec `page.clock` ; export puis lecture du fichier téléchargé ; captures du créateur et du comparateur en clair et en sombre

## Fin de tâche

Cocher S17 dans `plan/PROGRESS.md`, vérifier une dernière fois les thèmes × clair/sombre (importés et créé), `npm run check:all` vert, commit `S17: Outils de thème`, tâche suivante.
