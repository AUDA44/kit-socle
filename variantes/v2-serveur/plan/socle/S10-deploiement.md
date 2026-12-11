# S10 · Déploiement du serveur interne

**Lot** : 0 · Socle · **Variante** : V2 · Serveur interne

## Objectif

Rendre l'installation sur une machine du réseau simple et documentée.

## À lire avant de coder

- docs/socle/DEPLOIEMENT.md (déploiement à la demande, choix D5)
- docs/socle/STOCKAGE_SECURITE.md (V2) §Déploiement

## Livrables

- Déjà fournis : `npm run serveur`, `/api/sante`, sauvegarde quotidienne de la base, reprise d'un dossier V1 (`npm run serveur:importer -- <dossier>`)
- Déjà fournis aussi : service Linux (`deploiement/application.service`) et Windows (`deploiement/installer-service-windows.ps1`, NSSM), script de mise à jour du serveur (`deploiement/serveur.sh`, `serveur.ps1`), `npm run deployer`
- `.env.example` complet (PORT, DOSSIER_DONNEES, SAUVEGARDES_CONSERVEES, variables de déploiement)
- README_UTILISATEUR.md : installation, mise à jour, sauvegarde, restauration, HTTPS

## Déploiement automatique (choix D5 du cadrage)

1. **Rappeler le choix initial** à l'utilisateur et le faire confirmer, en choix multiple : « Au cadrage (D5), vous aviez choisi : <réponse>. A le garder / B le changer (préciser) ». Sans réponse : garder le choix initial. Un changement est noté dans `docs/DECISIONS.md` (date, ancien et nouveau choix, raison).
2. Choix « non » (A) : rien de plus ; la livraison reste manuelle (section précédente).
3. Choix « oui » : suivre `docs/socle/DEPLOIEMENT.md` :
   - [ ] Service installé une fois sur la machine (`deploiement/application.service` sous Linux, `deploiement/installer-service-windows.ps1` sous Windows) : à faire par l'administrateur de la machine, guidé par README_UTILISATEUR.md
   - [ ] Depuis le poste (B, D) : `.env.example` documenté (mode `ssh` pour Linux, `dossier` + `DEPLOIEMENT_COMMANDE` pour Windows) ; `npm run deployer -- --essai` sans erreur
   - [ ] Bouton GitHub (C, D, serveur Linux joignable en SSH depuis GitHub) : copier `deploiement/github/deployer.yml` dans `.github/workflows/` (fichier protégé : ligne dans `plan/GARDE-FOUS.md`, validation par l'utilisateur), environnement GitHub « production » avec relecteur requis, secrets et variables listés en tête du fichier
4. **Ne jamais lancer le déploiement réel** (`npm run deployer` sans `--essai`, bouton GitHub) : c'est l'utilisateur qui le fait. Écrire dans `plan/BLOCKERS.md`, sous « Actions utilisateur », ce qu'il doit renseigner (secrets, accès) et lancer.

## Critères d'acceptation

- [ ] Installation testée sur une machine vierge en suivant uniquement le README
- [ ] Choix D5 rappelé, confirmé (ou changé et tracé) ; si « oui », essai à blanc du déploiement sans erreur
- [ ] `npm run check` vert (dont `npm run deps`)

## Tests

- Vitest : /api/sante (fourni) ; essai d'installation en service

## Fin de tâche

Cocher S10 dans `plan/PROGRESS.md`, commit `S10: Déploiement du serveur interne`, tâche suivante.
