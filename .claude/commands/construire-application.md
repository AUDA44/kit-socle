---
model: sonnet
description: Construction de l'application, tâche par tâche, selon plan/PROGRESS.md.
---

Construis l'application décrite dans `docs/SPEC.md`, sur le socle de ce dépôt.

1. Si `docs/SPEC.md` ou les tâches `plan/tasks/Fxx-*.md` n'existent pas : arrête-toi et propose de lancer `/cadrer-application`.
2. Lis `.github/copilot-instructions.md` (protocole de construction), `docs/DECISIONS.md` (dont le **mode de construction** : autonome ou pause par lot), `docs/socle/ARCHITECTURE.md`, `docs/socle/DEFINITION_OF_DONE.md` et `plan/PROGRESS.md`.
3. `npm install` si `node_modules` est absent, puis `npm run check`.
4. Réalise les tâches dans l'ordre, à partir de la première non cochée : lire la tâche, implémenter **complètement**, `npm run check:tache` avant le commit (quel contrôle à quel moment : `docs/socle/TESTS.md` ; l'outil choisit vérification rapide ou complète selon le risque et la cadence ; tâche S00 et tâches du socle à construire (S10, S13 à S17) : `-- --complet` ; S01 à S09, S11 et S12, couvertes par S00, se cochent avec elle sans autre contrôle ; + `npm run e2e` si vérification rapide et écran modifié sans que son parcours de test change ; en fin de lot : passe de design, `npm run check:lot`, relecture indépendante `docs/socle/RELECTURE.md`, corrections) ; journal dans `plan/JOURNAL.md`, vérifier les critères et la définition de « terminé », cocher, ligne de fin du journal avec `Skills : …` (skills réellement ouverts), commit, tâche suivante.
4 bis. **Mode parallèle** (v17), seulement si `package.json` contient `"construction": { "parallele": n }` avec n ≥ 2 (choix du cadrage ; sinon ignore ce point) : tu es l'**orchestrateur**, tu ne codes pas les tâches en parallèle toi-même. Pour chaque lot :
   1. `npm run plan:vagues -- --prochaine` donne la prochaine vague (JSON : lot, tâches). Une seule tâche (l'outil met toujours seules les tâches Expert et celles qui touchent le socle) : fais-la comme au point 4 (séquentiel), puis recommence. L'outil refuse (erreur) tant que le plan a une dépendance inconnue ou une tâche bloquée : corrige le plan d'abord.
   2. Sinon : arbre de travail commité, puis **un seul message** qui lance un sous-agent `constructeur-parallele` par tâche de la vague (« Tâche <id> »), au plus n à la fois. Attends leurs comptes rendus.
   3. `npm run construire:fusionner -- <ids>` : fusion, contrôle complet, cases cochées et journal. Tâche refusée (hors périmètre, conflit, fragment de journal absent) : refais-la en séquentiel (point 4) sur l'arbre fusionné. Contrôle rouge : corrige, committe, relance la même commande.
   4. Recommence jusqu'à la fin du lot, puis fin de lot inchangée (passe de design, `check:lot`, relecture). Reprise après interruption : relancer `/construire-application` (les branches `tache/<id>` déjà prêtes sont fusionnées par la même commande).
5. Mode autonome : ne t'arrête pas et ne pose pas de question ; tranche les points non couverts (notés dans `docs/DECISIONS.md`) et consigne les blocages dans `plan/BLOCKERS.md`. Mode par lot : à la fin de chaque lot, compte rendu (livré, comment tester via `#/demo`, réserves) puis attends « continuer » ou des corrections.
6. Reprise : relancer cette même commande reprend à la première tâche non cochée.
7. Tâche marquée « Exécutant : Expert » dans son fichier : confie-la au sous-agent `expert` ; tâche qui échoue deux fois : idem. Si ton modèle est de niveau élevé (choix « Opus » pour le Constructeur au cadrage, question M ; voir `npm run modeles`), réalise toi-même les tâches « Exécutant : Expert » et les tâches en échec, sans sous-agent, avec un soin renforcé (tests des cas limites et des refus de droits). Design (passe de fin de lot prévue par le profil, écran clé ou sur mesure) : sous-agent `designer`, jamais fait par le constructeur. Fin de lot avec relecture prévue par le profil : sous-agent `relecteur`. Les modèles de ces agents sont ceux choisis au cadrage (`npm run modeles`).
8. Fin : `npm run check:lot` vert, `README_UTILISATEUR.md`, section « Bilan » de `plan/PROGRESS.md`.

Consigne supplémentaire de l'utilisateur (peut être vide) : « $ARGUMENTS »
