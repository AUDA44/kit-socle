# Passer une application au Kit Socle v21

> Note de mise à jour (procédure générale : `docs/socle/MISE-A-JOUR-KIT.md`, commande `/mettre-a-jour-kit`). Mise à jour garantie depuis la v12.2.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| Module Qualité : onglet « Validation et score » | Les critères qu'aucun test ne peut prouver se valident à l'écran : RGAA 4.1.2 (106 critères, avec sa correspondance WCAG 2.1, écran par écran sur un échantillon), RGESN 2024 (78), RGPD (10), relecture, exploitation, charte Orange. Chaque réponse porte le nom, la date, une justification et une preuve ; elle expire après 3, 6 ou 12 mois selon la famille |
| Score honnête | « 93 %, dont 82 % prouvés et 11 % déclarés » : moyenne des 8 domaines (un domaine non évalué compte 0), chaque critère manuel pèse autant ; un « déclaré » ne devient jamais « prouvé » ; une mesure automatique non vérifiable est « non prouvée », une estimation ne compte pas ; « Non applicable » exige une justification ; une réponse datée dans le futur est ignorée ; alertes au-delà de 30 % déclarés et de 30 % « Non applicable » ; « conforme » n'apparaît qu'avec un audit externe de moins de 3 ans |
| Rôle « Qualité » | Ajouté à `src/parametres.ts` par la mise à jour : voit l'écran Qualité et valide les critères, n'écrit jamais dans les données des projets. Pour le retirer, supprimer sa ligne |
| Enregistrement | Les validations sont rangées dans `_qualite/validations.json` (dossier partagé, serveur V2 ou base V3). Bouton « Exporter » : fichier `VALIDATIONS.json` à committer dans `docs/conformite/` pour garder la trace dans Git ; bouton « Importer » pour le relire |
| Droits V2 et V3 | Le dossier `_qualite/` est écrit par l'administrateur et le rôle global « qualite » (serveur V2, migration SQL `0004_qualite.sql` en V3) ; pour ce rôle, les validations sont en ajout seul (ni retrait, ni réécriture, ni suppression) ; le rôle « qualite » n'écrit dans aucun projet. Il lit les projets (rôle global) : pour auditer un écran métier, lui donner aussi « Lecteur » sur le projet |
| Déclarations | Accessibilité : l'état « totalement, partiellement ou non conforme » n'est écrit qu'avec `"externe": true` dans `RGAA-AUDIT.json` (audit par un organisme externe) ; sinon « Auto-évaluation » et le taux. Écoconception : brouillon au plan du modèle de l'Arcep (onglet Validation, famille RGESN) |

## Points d'attention

- **Statuts RGAA déjà saisis** : la mise à jour les reprend de `docs/conformite/RGAA-AUDIT.json` dans `docs/conformite/VALIDATIONS.json`, sur un écran « Application entière ». Les importer dans Qualité › Validation et score : les « Oui » repris restent « non évalués » jusqu'à l'ajout d'une preuve. Définir ensuite l'échantillon d'écrans et compléter écran par écran.
- **Déclaration d'accessibilité** : sans `"externe": true` dans `RGAA-AUDIT.json`, elle n'affiche plus d'état de conformité mais une auto-évaluation.
- **Rôle « qualite » déjà présent** dans l'application avec un autre sens : la mise à jour le signale ; depuis la v21, ce code n'écrit plus dans les projets.
- **Le score baisse au début** : tant que rien n'est validé, les critères manuels comptent 0. C'est voulu : le score ne mesure plus seulement ce que les tests voient.
- **V3** : appliquer la migration `supabase/migrations/0004_qualite.sql` (`supabase db push`) avant de donner le rôle « qualite » à un compte.
- **Rôle « qualite » global seulement** : donné sur un seul projet, il ne permet pas d'enregistrer de validations (elles concernent toute l'application).
- **Auto-évaluation** : ce score prépare un audit externe, il ne le remplace pas.

## v21.1 : validations transmises à Vigie

| Évolution | Effet dans l'application |
|---|---|
| Bloc `validations` dans `reports/qualite.json` | Au format `vigie-validations` (version 1) que lit Vigie 4.2.0, qui le reprend en « Déclaré », jamais en « Prouvé ». Aucun champ d'état, de statut ni de fiabilité. Une saisie incomplète n'est pas exportée : nom, date (pas dans le futur) et justification obligatoires, preuve obligatoire pour « oui » |
| Sources | `docs/conformite/VALIDATIONS.json` (exporté depuis Qualité › Validation et score) pour les critères ; `docs/conformite/RGAA-AUDIT.json` pour la grille RGAA ; `plan/relectures/` pour la dernière relecture acceptée et indépendante, avec l'empreinte de la version relue ; l'audit externe valable de l'onglet |
| Correspondance | `rgpd-registre` ← rgpd-1, `rgpd-information` ← rgpd-4, `rgpd-conservation` ← rgpd-2, `rgpd-purge` ← rgpd-3, `rgpd-droits` ← rgpd-5, `rgpd-aipd` ← rgpd-10, `rgesn-utilite` ← RGESN 1.1, `rgesn-referent` ← 1.3, `rgesn-objectifs` ← 1.5, `rgesn-hebergeur` ← 8.1, `rgesn-sauvegardes` ← exploitation-1 (sauvegarde restaurée), `rgesn-contenus` ← RGESN 5.1 à 5.7 (tous répondus ; « non » si l'un est « non »), `rgesn-contenus-revue` ← 5.8, `rgesn-ia-besoin` ← 9.1, `rgesn-ia-modele` ← 9.2, `a11y-lecteur` ← nouveau critère du kit « parcours principaux faits au lecteur d'écran », `relecture` ← `plan/relectures/` |
| `RGAA-AUDIT.json` | Chaque critère accepte trois champs facultatifs : `auteur`, `date` (AAAA-MM-JJ) et `preuve`. Seuls les critères qui ont un auteur, une date et un commentaire (la justification), plus une preuve pour « conforme », partent vers Vigie, sous le nom du périmètre de l'audit |
| Fichier livré | Le bloc reste dans le dépôt : il n'est pas intégré au fichier de l'application (noms des valideurs) |
