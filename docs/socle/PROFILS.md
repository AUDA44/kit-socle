# Profils de construction

Le profil, choisi au cadrage (question D0 de `CADRAGE.md`), fixe **ce que l'agent construit** et **combien il raisonne**, donc la consommation de crédits. Les contrôles automatiques (`check:tache`, `check:lot`) sont identiques dans tous les profils : ils coûtent du temps machine, pas des crédits. Le profil est écrit dans `package.json` « profil » (champ protégé) et dans `docs/DECISIONS.md`.

## Tâches du socle par profil

Dans les trois variantes, le socle est **précodé** : les tâches S01 à S09 sont des vérifications et des adaptations (voir `docs/socle/SOCLE-PRECODE.md`), quel que soit le profil.

| Tâche | Essentiel | Standard | Complet |
|---|---|---|---|
| S01 · Coquille, registre, composants de base | Oui (composants essentiels seulement) | Oui | Oui |
| S02 · Domaine commun | Oui | Oui | Oui |
| S03 à S06 · Données, dépôt, sauvegardes, connexion (variante) | Oui | Oui | Oui |
| S07 · Store, annuler, démo | Oui | Oui | Oui |
| S08 · Annuaire, calendrier | Si demandé | Si demandé | Si demandé |
| S09 · Excel, administration | Administration seule, Excel si demandé | Oui | Oui |
| S10 · Livraison / déploiement | Oui | Oui | Oui |
| S11 · Interface premium | Non (thème Classique, composants de S01) | Oui | Oui |
| S12 · Thèmes Classique et Glassy | Non | Oui | Oui |
| S13 à S17 · Thèmes avancés (catalogue, décors, menus, préférences, outils) | Non | Si A10 = oui | Oui |
| Z01 · Finitions | Oui | Oui | Oui |

Les tâches retirées n'apparaissent pas dans `plan/PROGRESS.md`. Les thèmes avancés, quand ils sont retenus, sont placés dans un **lot « Finition visuelle »** après les lots fonctionnels : la première fonctionnalité métier arrive plus tôt.

## Pratiques par profil

| Pratique | Essentiel | Standard | Complet |
|---|---|---|---|
| Lots fonctionnels | 1 ou 2 | Selon le cadrage | Selon le cadrage |
| Relecture indépendante | Une seule, en finition (`plan/relectures/lot-final.md`) | Chaque lot | Chaque lot |
| Passe de design (skills, agent Designer sur Opus) | En finition seulement | Chaque lot | Chaque lot |
| Modèles des agents (question M, `npm run modeles`) | Recommandés : Constructeur Sonnet 5.5, Expert Opus 5.5 pour les tâches à risque et les échecs répétés ; Constructeur sur Opus au choix (il fait alors lui-même les tâches Expert) | Idem | Idem |
| Relecture (automatique) | Opus 5.5 (relecture finale seulement) | Opus 5.5 | Opus 5.5 |
| Performance, mutation (D4) | Jamais par défaut | Selon D4 | Selon D4 |

## Règle de recommandation (appliquée par l'agent au cadrage)

- **Essentiel** : 3 modules au plus, 20 utilisateurs au plus, pas de reprise Excel complexe, pas d'exigence visuelle particulière.
- **Complet** : demande explicite d'une interface vitrine (thèmes avancés, décors), ou volumes importants, ou application destinée à de nombreux utilisateurs.
- **Standard** dans tous les autres cas.

## Économiser les crédits, quel que soit le profil

1. Remplir `CADRAGE.md` : un seul échange de cadrage au lieu de trois.
2. Bascule automatique : Opus 5.5 pour le cadrage, la relecture et les tâches en échec répété ; Sonnet 5.5 pour tout le reste.
3. Mode par lot (B) : vous corrigez tôt, l'agent ne refait pas un lot entier.
4. Une conversation par lot : l'agent repart de `plan/PROGRESS.md` et du journal, sans traîner l'historique des lots précédents.
5. Pas de `/impeccable` ni de relecture en dehors des moments prévus par le profil.
