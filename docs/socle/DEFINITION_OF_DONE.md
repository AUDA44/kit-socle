# Définition de « terminé » — s'applique à CHAQUE tâche de fonctionnalité (Fxx)

Une fonctionnalité livrée partiellement n'est pas terminée. Avant de cocher une tâche, chaque ligne applicable doit être vraie.

## Données
- [ ] Types et schémas Zod de chaque collection du module (`data/schema.ts`), alignés sur `docs/DATA_MODEL.md`
- [ ] Collection déclarée dans `module.ts` (fichier, propriétaire, données de démo valides au schéma)
- [ ] Toutes les écritures passent par `data/actions.ts` → `Depot` du socle (version, journal) ; annulables par Ctrl+Z

## Règles métier
- [ ] Toutes les règles de `docs/BUSINESS_RULES.md` concernant la tâche sont implémentées en fonctions pures dans `domain/`
- [ ] Un test par règle, avec les exemples chiffrés du document et les cas limites (valeurs absentes, dates aberrantes, listes vides)

## Interface
- [ ] Chaque vue prévue est livrée avec **toutes** les interactions listées (créer, modifier, supprimer avec confirmation, changer de statut, glisser-déposer, filtres…)
- [ ] États vide, chargement, erreur, verrou occupé et lecture seule (droits) gérés
- [ ] Conforme à `docs/socle/UI_SYSTEME.md` et au skill `interface-socle` (composants du socle et de la vitrine, jetons, thèmes clair et sombre, graphiques thémés, motion, accessibilité clavier) ; vérifié dans les 2 thèmes × 2 modes (Classique, Glassy ; clair, sombre) ; checklist pré-livraison de `ui-ux-pro-max/references/pro-rules.md` passée
- [ ] Aucun bouton, lien ou menu sans effet ; aucun texte de remplissage ; libellés dans la langue de l'application

## Intégration
- [ ] Routes, menu, compteurs, droits déclarés dans `module.ts` ; module ajouté à `src/modules/index.ts`
- [ ] Liens avec les autres modules via `index.ts` (lecture) et événements (`events.ts`) ; aucun import profond ; `npm run deps` vert
- [ ] Importeurs / exporteurs Excel prévus par `docs/EXCEL.md` déclarés et testés (aller-retour)
- [ ] Blocs offerts au tableau de bord global, s'ils sont prévus
- [ ] Recherche Ctrl+K indexe les objets du module

## Qualité
- [ ] Règles `R-…` de la tâche citées dans au moins un test (`npm run tracabilite`) ; couverture de `domain/` ≥ 90 %
- [ ] Essais ratés et contournements notés dans `plan/JOURNAL.md` ; ligne de fin de tâche avec « Skills : … » (skills réellement ouverts)
- [ ] Contrôles au bon moment (`docs/socle/TESTS.md`) : `npm run check:tache` vert à chaque tâche ; en fin de lot `npm run check:lot` vert et relecture indépendante sans constat bloquant ni majeur ouvert
- [ ] Droits vérifiés au bon endroit selon la variante : interface (V1), API du serveur (V2), politiques RLS (V3)
- [ ] Données sur des personnes : nécessaires à la finalité, déclarées dans `src/conformite.json`, jamais sensibles sans décision, couvertes par l'export du droit d'accès ; `npm run conformite` relancé si D6 ou D7 a changé (skill `conformite`)
- [ ] Au moins un test E2E Playwright du parcours principal en `#/demo`, sans erreur console ; suite E2E existante toujours verte
- [ ] `README.md` du module à jour (rôle, collections, événements publiés/écoutés, API, écrans)
- [ ] Décisions prises en cours de route notées dans `docs/DECISIONS.md`
