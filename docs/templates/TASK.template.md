# Fxx · <Titre : une tranche verticale utilisable>

**Lot** : <n · nom> · **Module** : `src/modules/<module>/` · **Dépend de** : <Sxx, Fxx : seulement les tâches dont celle-ci utilise réellement les données, les règles ou les écrans> · **Socle touché** : <aucun | fichiers hors du module : src/core/…, package.json…>

**Exécutant** : <Constructeur | Expert> · **Raison** : <pour Expert : droits ou sécurité, migration ou reprise de données, calcul métier à règles imbriquées, concurrence ou synchronisation, intégration externe>

## Objectif
<Ce que l'utilisateur pourra faire à la fin de cette tâche, en une ou deux phrases.>

## À lire avant de coder
- docs/SPEC.md §<5.x>
- docs/DATA_MODEL.md §<collection>
- docs/BUSINESS_RULES.md R-<MOD>-01 … R-<MOD>-nn, et le skill `.github/skills/regles-metier/SKILL.md`
- docs/EXCEL.md §<onglet> (si concerné), et le skill `.github/skills/import-excel/SKILL.md`
- docs/socle/DEFINITION_OF_DONE.md
- Module issu de la maquette (cadrage express) : partir du code de `src/modules/<module>/`, garder ce qui convient, compléter champs, règles, droits et tests, puis retirer les mentions « MAQUETTE » de `module.ts`, `domain/regles.ts`, `ui/` et du README

## Livrables
- `data/` : schéma(s), actions, sélecteurs, données de démo (<nombre> objets cohérents)
- `domain/` : <fonctions> + tests
- `ui/` : <vues et interactions précises>
- `module.ts` : routes, menu, droits, collections, importeurs, blocs de tableau de bord
- `events.ts` : <événements publiés> ; abonnements : <événements écoutés>
- `README.md` du module

## Critères d'acceptation (vérifiables)
- [ ] <scénario 1 avec données de démo et résultat attendu>
- [ ] <scénario 2>
- [ ] Définition de « terminé » respectée intégralement
- [ ] `npm run check:tache` vert (rapide ou complet selon l'outil) ; E2E du parcours principal vert ; `npm run check:lot` vert si dernière tâche du lot

## Tests
- Vitest : <règles>
- Playwright : <parcours en #/demo>

## Fin de tâche
Tâche « Expert » : réalisée par l'agent Expert, ou directement par le Constructeur s'il est sur un modèle de niveau élevé (question M) ; si le sous-agent est refusé, voir les consignes de l'agent Constructeur. Puis cocher dans `plan/PROGRESS.md`, ligne de fin dans `plan/JOURNAL.md` avec `Skills : …` (skills réellement ouverts), commit `Fxx: <titre>`, puis tâche suivante (ou compte rendu si fin de lot en mode B).
