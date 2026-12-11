# S10 · Déploiement (hébergement statique + Supabase)

**Lot** : 0 · Socle · **Variante** : V3 · Cloud Supabase

## Objectif

Rendre la mise en ligne reproductible.

## À lire avant de coder

- docs/socle/DEPLOIEMENT.md (déploiement à la demande, choix D5)
- docs/socle/STOCKAGE_SECURITE.md (V3) §Déploiement

## Livrables

- `.env.example` (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_DOMAINE_COMPTES), scripts `npm run supabase:migrer` (CLI) et guide pas à pas (création du projet, migrations, URL de redirection, variables chez l'hébergeur)
- Fichier de configuration de l'hébergeur retenu (ex. `vercel.json` avec repli SPA)
- README_UTILISATEUR.md : mise en ligne, gestion des accès, sauvegardes

## Déploiement automatique (choix D5 du cadrage)

1. **Rappeler le choix initial** à l'utilisateur et le faire confirmer, en choix multiple : « Au cadrage (D5), vous aviez choisi : <réponse>. A le garder / B le changer (préciser) ». Sans réponse : garder le choix initial. Un changement est noté dans `docs/DECISIONS.md` (date, ancien et nouveau choix, raison).
2. Choix « non » (A) : rien de plus ; la livraison reste manuelle (section précédente).
3. Choix « oui » : suivre `docs/socle/DEPLOIEMENT.md` :
   - [ ] Hébergeur confirmé (Vercel, Netlify ou aucun) ; projet créé chez l'hébergeur par l'utilisateur
   - [ ] Depuis le poste (B, D) : variables de `.env.example` documentées ; `npm run deployer -- --essai` sans erreur
   - [ ] Bouton GitHub (C, D) : copier `deploiement/github/deployer.yml` dans `.github/workflows/` (fichier protégé : ligne dans `plan/GARDE-FOUS.md`, validation par l'utilisateur), environnement GitHub « production » avec relecteur requis, secrets et variables listés en tête du fichier
4. **Ne jamais lancer le déploiement réel** (`npm run deployer` sans `--essai`, bouton GitHub) : c'est l'utilisateur qui le fait. Écrire dans `plan/BLOCKERS.md`, sous « Actions utilisateur », ce qu'il doit renseigner (secrets, accès) et lancer.

## Critères d'acceptation

- [ ] Mise en ligne testée en suivant uniquement le guide
- [ ] Choix D5 rappelé, confirmé (ou changé et tracé) ; si « oui », essai à blanc du déploiement sans erreur
- [ ] `npm run check` vert (dont `npm run deps`)

## Tests

- Playwright : parcours démo sur le build de production

## Fin de tâche

Cocher S10 dans `plan/PROGRESS.md`, commit `S10: Déploiement (hébergement statique + Supabase)`, tâche suivante.
