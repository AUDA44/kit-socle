# Système d'interface du socle

## Charte par défaut (modifiable au cadrage)

Menu latéral sombre `#12152A` · fond `#F3F4F9` · cartes blanches bord `#E2E5EF` rayon 16 px · accent indigo `#4F46E5` · texte `#151A2D` / secondaire `#586079` · police IBM Plex Sans si installée, sinon Segoe UI ; IBM Plex Mono / Consolas pour les références et chiffres (tabulaires). Variables par thème et par mode dans `src/styles/themes/` (le cadrage peut changer `--accent`, ajouter un logo, des couleurs de statut).

Couleurs de statut génériques : neutre `#64748B`, attente `#D97706`, en cours `#2563EB`, terminé `#059669`, abandonné `#374151`, alerte `#B91C1C`, à venir `#A855F7`, jalon `#F59E0B`. Toujours doublées d'un libellé.

## Coquille

Menu latéral (sections et entrées **déclarées par les modules**, compteurs), sélecteur d'espace, état de synchronisation, utilisateur ; en-tête de page (fil, titre, actions) ; recherche **Ctrl+K** ; thème ; mode présentation (`P`) ; toasts avec « Annuler » ; bandeaux (démo, verrou, conflit, fichier invalide, autorisation).

## Composants (`src/core/ui`)

Button, Chip, Segmented, Tag, Card, KpiCard, Drawer (fiche latérale 520 px), Dialog, Toast, Avatar / AvatarStack, ProgressBar, Ring, Banner, EmptyState, Icon (SVG inline), Table (TanStack, tri, pied, colonnes secondaires), FilterBar, Onglets, ZoneTexte, Kanban générique, Gantt générique, grille de charge, feuille de temps, Meteo, ListeAlertes, carte de chaleur, calendrier, assistant multi-étapes. Les modules les composent ; ils ne recréent pas de styles.

## Thèmes

Deux thèmes livrés, chacun en clair et sombre : **Classique** (cette charte, inchangée) et **Glassy** (verre dépoli, halos). Choix réservé à l'administrateur (Administration › Apparence) ; ajout d'un thème en 3 étapes sans toucher aux modules. Les composants utilisent `.surface`, `.surface-plate`, `.champ` et les variables du thème, jamais de valeurs en dur. Détail : `docs/socle/THEMES.md`.

## Niveau de finition et skills de design

La bibliothèque complète (boutons et états, graphiques thémés, KPI animés, transitions, fonds animés, vitrine `#/vitrine`) est décrite dans `.github/skills/interface-socle/SKILL.md` et livrée par la tâche **S11**. Les skills `ui-ux-pro-max`, `impeccable` et `motion-design` servent au cadrage (`DESIGN.md`), à chaque écran et aux passes de design de fin de lot. Polices IBM Plex embarquées (`src/styles/fonts.ts`), icônes `lucide-react`.

## Motion

Apparition en cascade (450 ms), barres et jauges qui se déploient (700 ms), carte soulevée pendant le glisser, zone de dépôt en pointillés, panneau latéral qui glisse, pulsation des alertes, compteurs animés, fondu entre vues (150 ms). Tout est coupé par `prefers-reduced-motion`. Pas d'emoji. Dégradés et fonds animés uniquement sur la connexion, l'accueil, les états vides et la présentation (jamais derrière des données).

## Accessibilité

Contraste AA, focus visible, navigation clavier complète (dnd-kit KeyboardSensor, flèches dans Gantt et calendrier), rôles ARIA, cibles ≥ 36 px, audit axe-core dans les E2E (lot final).

## Raccourcis par défaut

`/` ou Ctrl+K recherche · `N` nouvel élément dans l'écran courant · `P` présentation · `T` aujourd'hui (vues temporelles) · `←` `→` élément précédent / suivant dans une fiche · `Échap` fermer · Ctrl+Z / Ctrl+Y.
