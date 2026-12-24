# Mise à jour vers la v24.7 — les tests au bon moment

Audit du 23 décembre 2026 : tests solides, mais lancés trop souvent, sur un seul cœur, et parfois pour rien. Aucun test n'est retiré.

| # | Avant | Maintenant |
|---|---|---|
| 1 | Tests unitaires et navigateurs sur un seul cœur d'une machine à deux cœurs | Deux au moins (`KIT_COEURS=1` pour revenir à un seul) ; mesures de durée (`perf`) toujours seules |
| 2 | `check:lot` refait en entier par le Constructeur, le Designer et le Relecteur sur le même code | Résultat repris si le code, les dépendances et Node sont identiques, pendant 24 h ; les contrôles de quelques secondes sont toujours relancés. GitHub et le déploiement refont tout |
| 3 | Modifier un parcours `tests/e2e/*.spec.ts` déclenchait le contrôle complet | Vérification rapide, puis ce parcours. Parcours du socle, tests de lot et parcours supprimé : toujours complet |
| 4 | Sur GitHub, les captures passaient en dernier (échec après environ 25 min) | En premier |
| 5 | Envoi avec des garde-fous non validés : échec certain sur GitHub | Le hook d'envoi prévient, sans bloquer |
| 6 | Une fusion relançait le contrôle d'un contenu déjà vert | Seuls les garde-fous sont revérifiés si tous les fichiers sont identiques (moins de 3 jours) |
| 7 | Consignes de test réparties dans plusieurs fichiers | Une règle unique, `docs/socle/TESTS.md`, citée par tous les agents ; un test vérifie qu'elle correspond aux outils |
| 8 | Construction parallèle : parcours navigateur lancés deux fois à chaque fusion | Une fois |

## À faire à la mise à jour

1. Valider les garde-fous (outils, configuration des tests, workflow et consignes changent).
2. `npm run check:lot`. Un test qui échoue seulement en parallèle dépend d'un autre test ou d'une durée : `KIT_COEURS=1 npm run test` le confirme, puis corriger le test.
3. Mesures de durée placées dans `tests/e2e/*.spec.ts` ou dans un `.test.ts` : les déplacer dans `tests/e2e/perf/` (skill `tests-et-preuves`, § 1).
