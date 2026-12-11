# S10 · Livraison dans le dossier partagé

**Lot** : 0 · Socle · **Variante** : V1 · Local

## Objectif

Préparer la livraison : fichier unique, structure du dossier partagé, droits conseillés, guide d'installation.

## À lire avant de coder

- docs/socle/DEPLOIEMENT.md (déploiement à la demande, choix D5)
- docs/socle/STOCKAGE_SECURITE.md
- docs/socle/VARIANTES.md

## Livrables

- Script `npm run livrer` : build puis copie de `dist/<appFile>` dans `livraison/` avec un `LISEZ-MOI.txt` (où le déposer, premier lancement, navigateurs)
- README_UTILISATEUR.md : section installation (dossier partagé, droits NTFS conseillés par espace et pour `_admin`, premier administrateur, sauvegardes)

## Déploiement automatique (choix D5 du cadrage)

1. **Rappeler le choix initial** à l'utilisateur et le faire confirmer, en choix multiple : « Au cadrage (D5), vous aviez choisi : <réponse>. A le garder / B le changer (préciser) ». Sans réponse : garder le choix initial. Un changement est noté dans `docs/DECISIONS.md` (date, ancien et nouveau choix, raison).
2. Choix « non » (A) : rien de plus ; la livraison reste manuelle (section précédente).
3. Choix « oui » : suivre `docs/socle/DEPLOIEMENT.md` :
   - [ ] `.env.example` : `DEPLOIEMENT_DOSSIER` documenté ; README_UTILISATEUR.md : section « Mettre à jour l'application » (`npm run deployer`, `--retour`)
   - [ ] `npm run deployer -- --essai` affiche le plan sans erreur (avec un `DEPLOIEMENT_DOSSIER` de test)
4. **Ne jamais lancer le déploiement réel** (`npm run deployer` sans `--essai`, bouton GitHub) : c'est l'utilisateur qui le fait. Écrire dans `plan/BLOCKERS.md`, sous « Actions utilisateur », ce qu'il doit renseigner (secrets, accès) et lancer.

## Critères d'acceptation

- [ ] Le fichier livré s'ouvre par double-clic depuis un dossier quelconque et propose de choisir le dossier de données
- [ ] Choix D5 rappelé, confirmé (ou changé et tracé) ; si « oui », essai à blanc du déploiement sans erreur
- [ ] `npm run check` vert (dont `npm run deps`)

## Tests

- Playwright : ouverture du fichier livré en file://

## Fin de tâche

Cocher S10 dans `plan/PROGRESS.md`, commit `S10: Livraison dans le dossier partagé`, tâche suivante.
