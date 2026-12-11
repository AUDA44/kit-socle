# S11 · Interface premium : bibliothèque visuelle, graphiques, mouvement, fonds animés, vitrine (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé) · **Couverte par S00** (cochée avec elle)

## Ce qui est déjà fait et testé

| Famille | Composants (`@core/ui`, sauf mention) |
|---|---|
| Boutons et actions | `Button` (variantes, `chargement`, `succes`, appui), `MenuActions` |
| Saisie | `Champ`, `Selection`, `MultiSelection`, `ChampNombre`, `ChampDate`, `Interrupteur`, `Curseur`, `Segmented` |
| Retours | `Toast` (avec action « Annuler »), `Banner`, `Squelette`, `EmptyState`, `Dialog`, `Drawer` |
| Données | `Table`, `TableauPagine` (tri, pagination, sélection, recherche, première colonne figée), `KpiCard` (compteur animé, mini-courbe), `Tag`, `Avatar`, `ProgressBar`, `Ring` |
| Vues métier | `Assistant` (étapes), `Historique` (frise d'une fiche), `Kanban` (colonnes, glisser-déposer et clavier), `CalendrierMois`, `CentreNotifications` |
| Graphiques (`@core/ui/graphiques`, Recharts thémé) | `GraphiqueCourbe`, `GraphiqueBarres`, `GraphiqueAnneau`, `GraphiqueJauge`, `GraphiqueEntonnoir`, `GraphiqueBurndown`, `GraphiqueRadar`, `CarteChaleur`, `Sparkline` : info-bulle, légende cliquable, `onSelection`, état vide, tableau des données pour les lecteurs d'écran |
| Mouvement (`@core/motion`) | Préréglages (entrée, sortie, cascade, ressort, transition de page) et `useTransitionsMouvement` (neutralisé si mouvement réduit) |
| Fonds animés | `FondAnime` : `aurore`, `constellation`, `grille` (pause onglet masqué, 30 images/s au plus, image fixe si mouvement réduit) |
| Vitrine | `#/vitrine`, **en développement seulement** (`npm run dev`) : chaque composant avec des données fictives, thème et mode au choix. Jamais dans le fichier livré |

Poids : seul ce qu'un écran utilise entre dans le fichier livré (graphiques importés depuis `@core/ui/graphiques`).

## À adapter au cadrage (dans S00)

- [ ] Jetons de `src/styles/tokens.css` (couleurs, rayons, ombres, durées) d'après `DESIGN.md`, si le cadrage demande une identité visuelle propre ; sinon rien.
- [ ] Rien d'autre : ne pas réécrire ni dupliquer un composant existant. Un besoin absent du catalogue se construit dans le module concerné, ou s'ajoute au socle s'il sert à plusieurs modules.
