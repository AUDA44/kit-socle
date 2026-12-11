# Z01 · Tableau de bord global, finitions, accessibilité, performance, documentation

**Lot** : Final · Finitions

## Objectif

Assembler le tableau de bord global à partir des blocs déclarés par les modules, puis passe de qualité et livraison.

## À lire avant de coder

- docs/SPEC.md §6
- docs/socle/UI_SYSTEME.md
- docs/socle/DEFINITION_OF_DONE.md

## Livrables

- Tableau de bord global (blocs `tableauDeBord` des modules, filtres, chiffres cliquables, mode présentation)
- Passe de design finale avec les skills (`.github/skills/interface-socle/SKILL.md` § 2) : impeccable `audit` + `polish` sur toute l'application, motion-design `director/choreography.md` pour l'homogénéité des animations
- Motion et accessibilité sur tous les écrans (audit axe-core : `@axe-core/playwright` autorisé en devDependency)
- Test de charge aux volumes de la SPEC
- Test de modularité : l'application fonctionne sans chacun des modules optionnels
- README_UTILISATEUR.md selon la variante (V1 : installation dans le dossier partagé et droits NTFS conseillés ; V2 : installation du serveur et accès ; V3 : projet Supabase et comptes), puis premier lancement, sauvegardes, import, FAQ verrou / conflit / restauration
- Documents de conformité complétés (`src/conformite.json`, `npm run conformite`) : registre RGPD, déclaration d'accessibilité, grille RGAA, RGESN

## Contrôle final

`npm run check:finition` : `check:lot` puis performance et mutation testing selon `package.json` « controles » (mutation : score ≥ 70 % sur `domain/`, rapport `reports/mutation/`). Avec le choix par défaut (mutation « à la demande »), proposer à l'utilisateur de lancer `npm run mutation` avant la livraison.

## Relecture finale

Après `check:finition` : relecture indépendante de toute l'application (`/relire-lot final`), rapport `plan/relectures/lot-final.md` au verdict « lot accepté » (vérifié par `npm run tracabilite`).

## Critères d'acceptation

- [ ] `npm run check:finition` vert (dont conformité `--strict` et garde-fous `--strict`)
- [ ] Aucune violation axe serious/critical
- [ ] Bilan complété dans plan/PROGRESS.md
- [ ] `npm run check` vert (dont `npm run deps`) ; aucune erreur console (V1 : en `file://`)

## Tests

- Playwright : parcours complet de bout en bout + axe

## Fin de tâche

Cocher Z01 dans `plan/PROGRESS.md`, commit `Z01: Tableau de bord global, finitions, accessibilité, performance, documentation`, tâche suivante.
