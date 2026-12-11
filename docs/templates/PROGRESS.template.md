# Avancement — <Nom de l'application>

Variante : <V1 local / V2 serveur interne / V3 Supabase> (docs/DECISIONS.md D01).
Mode de construction : <A autonome / B pause à la fin de chaque lot> (voir docs/DECISIONS.md D02) · modèles des agents : `npm run modeles` (question M).
L'agent coche chaque tâche (`- [x]` + date + résumé) et fait un commit. Reprise : première case non cochée.

## Cadrage
- [x] Cadrage validé le <date> → docs/SPEC.md, DATA_MODEL.md, BUSINESS_RULES.md, DECISIONS.md

## Lot 0 · Socle
<!-- Ne garder que les tâches du profil choisi : docs/socle/PROFILS.md -->
<!-- S00 vérifie une seule fois le socle précodé et coche S01 à S09, S11 et S12 avec elle (plan/socle/S00-socle-precode.md). -->
- [ ] **S00** · Socle précodé : une seule vérification, puis les adaptations du cadrage (couvre S01 à S09, S11 et S12) → `plan/socle/S00-socle-precode.md`
- [ ] **S01** · (couverte par S00) Coquille, registre de modules, bus d'événements, composants de base → `plan/socle/S01-coquille-registre.md`
- [ ] **S11** · (couverte par S00) Interface premium : bibliothèque visuelle, graphiques, mouvement, fonds animés, vitrine → `plan/socle/S11-interface-premium.md`
- [ ] **S02** · (couverte par S00) Types communs, normalisation, identifiants, listes du projet → `plan/socle/S02-domaine-commun.md`
- [ ] **S03** · (couverte par S00) <titre de S03 de la variante> → `plan/socle/S03-*.md`
- [ ] **S04** · (couverte par S00) <titre de S04 de la variante> → `plan/socle/S04-*.md`
- [ ] **S05** · (couverte par S00) <titre de S05 de la variante> → `plan/socle/S05-*.md`
- [ ] **S06** · (couverte par S00) <titre de S06 de la variante> → `plan/socle/S06-*.md`
- [ ] **S07** · (couverte par S00) Store, annuler/rétablir, mode démo → `plan/socle/S07-store-demo.md`
- [ ] **S08** · (couverte par S00) Annuaire des personnes et calendrier (si retenu au cadrage, sinon cocher « sans objet ») → `plan/socle/S08-annuaire.md`
- [ ] **S09** · (couverte par S00) Excel générique et assistant d'import, administration → `plan/socle/S09-excel-admin.md`

- [ ] **S12** · (couverte par S00) Gestion des thèmes : Classique et Glassy, choix réservé à l'administrateur → `plan/socle/S12-themes.md`
- [ ] **S10** · <titre de S10 de la variante : livraison / déploiement> → `plan/socle/S10-*.md`

## Lot 1 · <nom>
- [ ] **F01** · <titre> → `plan/tasks/F01-<slug>.md`

## Lot <n> · <nom>
- [ ] **Fxx** · …


## Lot finition visuelle · Thèmes avancés (profil Complet, ou Standard si A10 = oui)
- [ ] **S13** · Catalogue de thèmes importé de la référence Glassy v2 (réalisée par le kit, à vérifier) → `plan/socle/S13-catalogue-themes.md`
- [ ] **S14** · Décors animés des thèmes → `plan/socle/S14-decors-animes.md`
- [ ] **S15** · Menus et effets de surface : barre latérale, rendus du verre, préréglages, mode éco → `plan/socle/S15-menus-effets.md`
- [ ] **S16** · Administration de l'apparence, préférences utilisateur, thèmes intelligents → `plan/socle/S16-preferences-themes.md`
- [ ] **S17** · Outils de thème : créateur, favoris, comparateur, diaporama, export → `plan/socle/S17-outils-themes.md`

## Lot final · Finitions
- [ ] **Z01** · Tableau de bord global, finitions, accessibilité, performance, documentation → `plan/socle/Z01-finitions.md`

## Bilan
_À compléter à la fin : fonctionnalités livrées, réserves, taille du fichier, points à vérifier._
