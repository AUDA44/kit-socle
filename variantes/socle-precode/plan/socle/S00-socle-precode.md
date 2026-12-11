# S00 · Socle précodé : une seule vérification, puis les adaptations du cadrage (couvre S01 à S09, S11 et S12)

**Lot** : 0 · Socle · **Variante** : toutes (socle précodé)

## Pourquoi une seule tâche

Le code de S01 à S09, de S11 (bibliothèque d'interface, graphiques, vues métier, vitrine) et de S12 (écran Administration › Apparence) est **déjà écrit et testé** : le kit le vérifie avant chaque livraison sur un projet neuf de chaque variante, application renommée et thème par défaut changé. Le revérifier tâche par tâche, avec un contrôle complet à chaque fois, coûte plus d'une heure sans rien apprendre de plus. S00 fait **un seul contrôle complet** et les adaptations au métier, puis coche S01 à S09, S11 et S12 ensemble.

## Étapes

1. Lire `docs/socle/SOCLE-PRECODE.md`, puis, dans chaque fichier `plan/socle/S01` à `S09`, `S11` et `S12`, **seulement** la section « À adapter au cadrage ». Ne pas exécuter leurs sections « À vérifier » une à une : le contrôle de l'étape 3 les couvre.
2. Faire les adaptations qui concernent le cadrage (`docs/SPEC.md`, `docs/DECISIONS.md`), en une passe : nom de l'application (`src/core/app/marque.ts` et `appFile` de `package.json`, même nom), sections du menu, page d'accueil, référentiels du domaine commun, rôles et droits retenus, annuaire (S08 : « sans objet » s'il n'est pas retenu), modèles Excel et administration, jetons visuels d'après DESIGN.md (S11), thème par défaut et thèmes proposés (S12). Une adaptation sans objet se note « sans objet », on ne l'invente pas.
3. Un seul contrôle : `npm run check:tache -- --complet`. S'il échoue, corriger la cause (jamais le test ni le garde-fou), puis relancer.
4. Dans `plan/PROGRESS.md`, cocher **S00 puis S01 à S09, S11 et S12 ensemble** : `- [x]` + date + « précodé, vérifié par S00 » + les adaptations faites (ou « sans objet »). Une ligne dans `plan/JOURNAL.md` pour S00 avec `Skills : …`.
5. Un seul commit : `S00: socle précodé vérifié et adapté (S01–S09, S11, S12)`, puis la tâche suivante du lot 0 (S10).

## Critères d'acceptation

- [ ] Un seul contrôle complet vert pour tout le socle précodé
- [ ] Chaque adaptation de S01 à S09, S11 et S12 faite ou notée « sans objet »
- [ ] S00, S01 à S09, S11 et S12 cochés dans le même commit
