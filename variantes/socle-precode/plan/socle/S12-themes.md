# S12 · Gestion des thèmes : Classique et Glassy, choix réservé à l'administrateur (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé) · **Couverte par S00** (cochée avec elle)

## Ce qui est déjà fait et testé

- Écran **Administration › Apparence** (`src/modules/admin/ui/Apparence.tsx`) : une carte par thème avec aperçu clair et sombre, mode (au choix de chacun / toujours clair / toujours sombre), halos et décors, transparence réduite pour tous, bouton « Mode sobre », « Prévisualiser pour moi » (ce poste, cette session), « Appliquer à toute l'application » avec confirmation, date et auteur de la dernière modification.
- Réglages enregistrés dans la collection racine `parametres` (`_admin/parametres.json`, document `apparence`, `src/core/apparence/`) : journalisés par le dépôt, lisibles par tout compte connecté, modifiables seulement par un administrateur (droit `admin.apparence` à l'écran, règle du serveur en V2, sécurité de la base en V3).
- Application en direct et sur tous les postes (`SynchroApparence`, au chargement des données), mémorisée sur le poste pour éviter tout flash au démarrage ; bascule clair / sombre masquée quand l'administrateur impose un mode.
- Tests : règles de l'apparence, parcours administrateur (thème + mode imposé enregistrés), aperçu sans enregistrement, matrice des droits ; accessibilité, clavier, captures et sobriété de l'écran par les contrôles de lot.

## À adapter au cadrage (dans S00)

- [ ] Thème par défaut avant tout choix de l'administrateur : `THEME_PAR_DEFAUT` dans `src/core/themes/registre.ts` (choix D7 et `DESIGN.md`).
- [ ] Thèmes proposés : `themesAutorises` et `actifParDefaut` du registre ; mode sobre par défaut : `MODE_SOBRE_PAR_DEFAUT` (`src/core/themes/sobriete.ts`, choix D7).
- [ ] Rien d'autre : ne pas réécrire l'écran ni le stockage.
