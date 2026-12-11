# S16 · Administration de l'apparence, préférences utilisateur et thèmes intelligents

**Lot** : 0 · Socle (après S15)

## Objectif

Répartir le choix du thème entre l'administrateur et les utilisateurs :

- l'**administrateur** fixe le thème par défaut, la liste des thèmes autorisés, le verrouillage du mode, les saisons automatiques, les halos et décors, la transparence réduite ;
- **chaque utilisateur** choisit dans cette liste, règle ses effets, et profite des thèmes intelligents (heure, météo, saison).

Cette tâche **met à jour `parametresApparenceSchema`** et ajoute le schéma des préférences utilisateur.

## À lire avant de coder

- docs/socle/THEMES.md et plan/socle/S12-themes.md (écran Administration › Apparence à compléter), S13, S14, S15
- src/core/themes : `registre.ts` (schéma actuel), `dynamique.ts` (`themeEffectif`, `saisonCourante`, `themesAutorises`, `meteoDepuisCodeWmo`), `appliquer.ts`
- La référence `docs/references/glassy-themes-v2.html` (**environ 770 Ko : `grep -n` puis `sed -n 'début,finp'` uniquement**) :

| Fonction | Où chercher (grep) | Lignes |
|---|---|---|
| Grille de thèmes par catégorie, pastilles, recherche | `renderCats`, `renderCards`, `themeSearch`, `.cat-nav`, `.theme-browser` | 8276-8298 (CSS), 9013, 9465-9527 |
| Clair / sombre / système | `data-set-mode`, `resolveMode` | 8996-8998, 9058-9060 |
| Thème appliqué (saison puis dynamique) | `applyTheme`, `pickTheme`, `GlassySeason.effective` | 9528-9560, 13-80 |
| Saison automatique et dérogation (`override`) | `seasonSwitch`, `st.override`, `GlassySeason.current` | 9123, 9572, 346-357 |
| Météo : Open-Meteo, ville, géolocalisation, repli | `fetchLive`, `startLive`, `refreshLive`, `cityBox`, `weatherSel` | 9135-9150, 10180-10245 |
| Réévaluation chaque minute | `setInterval(… 60000)` | 10243-10244 |
| Date simulée (essais) | `simDate` | 9128, 9778-9785 |
| Favoris, récents | `favs`, `toggleFav`, `recents` | 9478-9495 |

## Schéma `parametresApparenceSchema` (à mettre à jour)

Document `parametres/apparence`, écriture réservée au droit `admin.apparence`. État actuel : `theme`, `mode`, `decor`, `transparenceReduite`, `themesAutorises`, `saisonsAuto`.

| Champ | Type, défaut | Rôle | Changement |
|---|---|---|---|
| `theme` | texte, `classique` | Thème **par défaut** (celui des utilisateurs qui n'ont rien choisi) | Sens précisé ; doit appartenir à la liste autorisée |
| `themesAutorises` | liste de textes, vide | Thèmes choisissables par les utilisateurs. Vide = les thèmes `actifParDefaut`. Les saisons s'ajoutent ici pour être utilisables | Validation : ids inconnus ou masqués refusés, `theme` toujours inclus |
| `mode` | `utilisateur` · `clair` · `sombre`, `utilisateur` | Verrouillage du mode : clair ou sombre imposé à tous, ou au choix de chacun | Inchangé |
| `saisonsAuto` | booléen, faux | Active le thème de saison pendant sa période, s'il est autorisé | Déjà fait : `themeEffectif` n'applique la saison que si son thème figure dans la liste autorisée |
| `decor` | booléen, vrai (faux si `MODE_SOBRE_PAR_DEFAUT`, choix D7) | Halos et décors animés (S14) | Inchangé |
| `transparenceReduite` | booléen, faux (vrai si `MODE_SOBRE_PAR_DEFAUT`) | Surfaces opaques pour tous | Inchangé |
| `menuParDefaut` | `barre` · `classique`, `barre` | Menu proposé tant que l'utilisateur n'a pas choisi | **Nouveau** (S15) |
| `effetsParDefaut` | `sobre` · `equilibre` · `spectaculaire`, `equilibre` | Préréglage d'effets par défaut | **Nouveau** (S15) |
| `meteo` | `manuel` · `auto` · `masque`, `manuel` | `auto` : appel d'Open-Meteo avec repli manuel ; `manuel` : aucun appel réseau ; `masque` : thème Météo retiré de la liste | **Nouveau** |
| `ville` | `{ nom, lat, lon }` ou nul | Ville par défaut de la météo | **Nouveau** |
| `themesPersonnalises` | liste de thèmes créés (S17), vide | Thèmes de l'administrateur, appliqués sans rebuild | **Nouveau**, rempli par S17 |

Mode sobre (D7) : le bouton « Mode sobre » de S12 pose aussi `effetsParDefaut: 'sobre'` et `meteo: 'manuel'` (aucun appel réseau) ; quand `MODE_SOBRE_PAR_DEFAUT` est vrai, ce sont aussi leurs valeurs par défaut (test).

Compatibilité : un document existant (`theme`, `mode`, `decor`, `transparenceReduite`) doit toujours se lire, les champs absents prenant leur défaut (test).

## Schéma `preferencesApparenceSchema` (nouveau)

Un document par utilisateur (collection `preferences`, id = identifiant de l'utilisateur), copie en cache local pour éviter le flash. Aucun droit particulier : chacun écrit les siennes. Non journalisé.

| Champ | Rôle |
|---|---|
| `theme` | Thème choisi (nul = thème par défaut). Ignoré s'il n'est plus autorisé |
| `mode` | `clair`, `sombre` ou `systeme` ; ignoré quand l'administrateur verrouille le mode |
| `favoris`, `recents` | Listes d'identifiants de thèmes |
| `derogationSaison` | Clé de saison écartée (par exemple `noel-2026`), nulle sinon |
| `meteo` | `{ source: 'reelle' ou 'manuelle', valeur: soleil, pluie, neige, brouillard ou orage, ville }` |
| `menu`, `verre`, `intensiteVerre`, `rayon`, `effets`, `eco`, `mouvement` | Réglages de S15 |

## Livrables

**Administration › Apparence** (complète S12)
- Liste de tous les thèmes par catégorie avec case « Autorisé », sélection du thème par défaut, pastilles et aperçu clair/sombre
- Les 9 thèmes de saison sont décochés d'origine et regroupés sous « Saisons et fêtes » avec leur période
- Verrouillage du mode, saisons automatiques, halos et décors, transparence réduite, menu et effets par défaut
- Météo : trois choix (manuel, automatique, masquée) et ville par défaut ; texte clair sur ce qui part vers `api.open-meteo.com` (coordonnées de la ville seulement)
- « Date simulée » pour essayer les saisons et l'heure (session seulement, non enregistrée)
- Bouton « Prévisualiser pour moi » et « Appliquer à toute l'application » avec confirmation, date et auteur, **journal** du changement (avant, après)

**Panneau Apparence (tous les utilisateurs)** : route `#/apparence`, aussi ouvert depuis le menu utilisateur
- Colonne de catégories avec compteurs (Favoris, Essentiels, Premium, Accessibilité, Intelligents, Saisons et fêtes, Mes thèmes) ; liste déroulante sous 720 px
- Champ de recherche (nom, description, catégorie)
- Grille de cartes : aperçu vivant, trois pastilles, nom, étoile favori ; seuls les thèmes autorisés
- Mode : système, clair, sombre (masqué si verrouillé, avec la raison affichée)
- Effets : lien vers les réglages de S15
- Bouton « Revenir au thème par défaut »

**Thèmes intelligents** (`src/core/themes`)
- Heure : phase recalculée **chaque minute** et au retour de l'onglet (aube 5-8 h clair, jour 8-18 h clair, crépuscule 18-21 h sombre, nuit 21-5 h sombre) ; change aussi le mode quand l'administrateur ne le verrouille pas
- Météo : `fetch` de `https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&current=weather_code&timezone=auto`, délai de 5 s, mise à jour toutes les 30 min, dernière valeur en cache. La ville se trouve par `https://geocoding-api.open-meteo.com/v1/search` (saisie d'une ville, géolocalisation seulement sur clic). Échec, hors ligne, réseau filtré ou `meteo = manuel` : **repli sur une météo choisie à la main** (liste de 5 météos), message clair ; `meteo = masque` : thème retiré
- Saison : thème de saison appliqué pendant sa période si `saisonsAuto`, autorisé et non écarté. **Dérogation** : si l'utilisateur choisit un autre thème pendant la saison, on enregistre `derogationSaison` = clé de l'occurrence (retournée par `saisonCourante`, par exemple `noel-2026`). La saison ne s'impose plus pour cette occurrence, mais revient à la suivante (`noel-2027`). Bouton « Reprendre le thème de saison »
- Ordre de résolution : thème de l'utilisateur (ou thème par défaut) → saison → variante heure ou météo

## Critères d'acceptation

- [ ] Le schéma accepte un ancien document `apparence` et applique les défauts ; ids inconnus refusés
- [ ] Un utilisateur sans droit `admin.apparence` ne voit pas l'administration et ne peut pas écrire `parametres/apparence` (interface et selon la variante : serveur V2, RLS V3)
- [ ] L'utilisateur ne voit et n'applique que les thèmes autorisés ; si son thème est retiré de la liste, retour au thème par défaut sans erreur
- [ ] Mode verrouillé : bascule clair/sombre masquée, mode imposé appliqué à tous
- [ ] Changement de l'administrateur propagé aux autres postes (rechargement ou synchronisation) sans flash au démarrage
- [ ] Chaque changement de l'administrateur est journalisé (auteur, date, avant, après)
- [ ] Heure : les quatre phases et leurs bornes exactes (4 h 59, 5 h, 7 h 59, 8 h, 17 h 59, 18 h, 20 h 59, 21 h) ; le thème change sans recharger, au plus 60 s après le seuil
- [ ] Météo : les cinq variantes selon les codes WMO ; réseau coupé : repli manuel sans erreur console ; `manuel` : **aucun appel réseau** (vérifié) ; `masque` : thème absent de la grille
- [ ] Saison : active seulement si `saisonsAuto`, thème autorisé et pas de dérogation ; dérogation conservée jusqu'à la fin de la saison, supprimée ensuite ; nouvelle occurrence = saison de retour
- [ ] Noël (1er déc. au 6 janv.) : le 3 janvier 2027 est encore Noël ; le 7 janvier 2027 ne l'est plus
- [ ] Recherche, catégories, favoris et récents fonctionnent ; clavier complet ; contraste AA
- [ ] Hors ligne complet (`file://`) : aucune requête réseau hors Open-Meteo, et celle-ci seulement si `meteo = auto`
- [ ] Tout est relu dans les thèmes autorisés × clair/sombre
- [ ] `npm run check:all` vert

## Tests

- Vitest : schéma (ancien document, ids invalides), `themesAutorises`, résolution complète (utilisateur, saison, dérogation, heure, météo) avec dates injectées, bornes horaires, codes WMO, repli météo (réponse invalide, délai dépassé), nettoyage de `derogationSaison`
- Playwright : administrateur change la liste et le thème par défaut puis un utilisateur le constate ; refus pour un non-administrateur ; horloge simulée (`page.clock`) pour l'heure et la saison ; `page.route` vers Open-Meteo (succès, échec, réseau coupé) ; panneau Apparence sur 390 px et 1280 px (captures)

## Fin de tâche

Cocher S16 dans `plan/PROGRESS.md`, commit `S16: Préférences de thème`, tâche suivante.

> **Météo et CSP** : le fichier livré interdit toute connexion sortante. Activer la météo réelle demande d'ajouter `https://api.open-meteo.com` et `https://geocoding-api.open-meteo.com` à `csp.connect` de `package.json` : c'est un garde-fou, donc demande dans `plan/GARDE-FOUS.md` et validation humaine.
