# Méthode de cadrage — express ou complet

But : obtenir tout ce qu'il faut pour choisir la variante d'hébergement, puis générer une SPEC, un modèle de données, des règles métier et des tâches **complètes** par fonctionnalité.

## Question M · Modèles des agents (avant tout)

Posée en premier, avant le choix express ou complet et avant toute question métier (sauf si `docs/cadrage/REPONSES.md` contient déjà M) :

1. **Outil** : GitHub Copilot, Claude Code ou claude.ai ; l'agent propose celui qu'il déduit, l'utilisateur confirme.
2. **Recommandations** (résultat de `npm run modeles`) : Cadreur Opus 5.5 · Constructeur Sonnet 5.5 · Expert, Designer et Relecteur Opus 5.5. **A** les garder (défaut) · **B** personnaliser.
3. **Si B**, pour chaque agent : les choix de `npm run modeles -- --proposer <agent>` (recommandé en A : seuls les modèles au niveau du rôle sont proposés ; jamais Haiku, ni Sonnet pour l'Expert, le Designer et le Relecteur), plus **Autre** : un nom de modèle, ajouté au besoin dans `config/modeles.json` (modèles non-Claude de Copilot compris, « non testé avec le kit »). Fable 5.1 n'est jamais proposé : seulement saisi à la main, avec l'avertissement sur le coût.
4. **Avertissements** (`npm run modeles -- --verifier <agent> <id>`) : sous le minimum du rôle, non testé, coût très élevé, niveau inconnu ; chacun est montré et confirmé.
5. **Récapitulatif** (modèle par agent, effet sur les crédits) puis « Je valide » ; `npm run modeles -- --appliquer agent=id …` écrit les fichiers d'agents et `config/modeles.json` ; l'utilisateur valide les fichiers protégés (`npm run garde-fous:valider "Modèles des agents"`). Réponse M notée dans `docs/cadrage/REPONSES.md`, puis dans `docs/DECISIONS.md`.

Plus tard, à tout moment : « changer le modèle d'un agent » refait les étapes 3 à 5 pour cet agent ; le changement vaut pour les conversations suivantes. Le Constructeur choisi sur un modèle de niveau élevé réalise lui-même les tâches Expert.

## Premier message : express ou complet

Après la question M, sauf si `CADRAGE.md` est rempli (mode accéléré ci-dessous), le premier message propose :
**A** cadrage express (3 questions, environ 3 minutes, puis une **maquette cliquable** à montrer avant de construire) ·
**B** cadrage complet (1 à 3 tours, comme ci-dessous). Recommandé : **A** pour voir vite, **B** si les règles métier sont nombreuses ou déjà connues.

## Cadrage express (choix A)

1. **Un seul message de questions**, chacune avec sa proposition par défaut :

| # | Question |
|---|---|
| E1 | Le but de l'application en une phrase, et les objets qu'elle gère (« des contrats, des fournisseurs… ») |
| E2 | Qui l'utilise : profils, nombre de personnes, qui saisit et qui consulte |
| E3 | Où elle tourne : dossier partagé (V1) · serveur interne (V2) · cloud Supabase (V3) — avec la variante recommandée d'après E1 et E2 |

2. **Toutes les autres questions** (blocs A, B, C, D) reçoivent leur valeur par défaut, consignées dans `docs/cadrage/REPONSES.md` avec la mention **« à confirmer »**.
3. **Maquette** (aucune règle métier codée, voir `docs/socle/SOCLE-PRECODE.md`, « Maquette ») :
    1. `node tools/appliquer-variante.mjs <v>`, `npm install`, nom de l'application dans `src/core/app/marque.ts` et `MAQUETTE = true` ;
    2. un module par objet cité en E1, l'objet lié avant celui qui le cite : `npm run nouveau-module -- <id> "<Nom>" <PREFIXE> --maquette "<champs>" --vues "<vues>"`. Champs plausibles d'après E1 (4 à 7 : un titre, un statut en liste, une date, un montant…), avec des **exemples réalistes** (`collaborateur:texte(Alice Martin|Bruno Leroy|…)`, `duree:nombre(7|14|21)`) et les **liens** entre objets (`session:ref(sessions)`). **Vues : chaque vue que l'utilisateur a nommée**, sur le module concerné : Kanban ou suivi par statut → `kanban:<champ liste>` ; calendrier ou planning → `calendrier:<champ date>` ; tableau de bord, indicateurs, graphiques → `indicateurs` ; export Excel → `export` ; notification ou alerte → `notification:<champ>=<valeur>` ;
    3. couleurs ou charte citées : `npm run theme-couleurs -- <id> "<Nom>" "#RRGGBB" ["#RRGGBB" …] --defaut` (Glassy aux couleurs données, lisibilité AA garantie ; sans code couleur fourni, proposer ceux de la charte publique et le dire ; application pour le groupe Orange : appliquer `docs/socle/CHARTE-ORANGE.md` et dire que les exigences internes d'Orange ne seront vérifiables qu'avec ses documents) ;
    4. ce que les outils ne produisent pas mais que la demande nomme (écran ou composant sur mesure) : l'ajouter dans le module maquette, avec des données fictives et **sans règle métier** ; ce travail de design se fait sur Opus (agent du cadrage s'il est sur Opus, sinon sous-agent **Designer**), jamais par le Constructeur ;
    5. **contrôle avant envoi** : relire la demande ligne par ligne ; chaque écran, vue, couleur ou fonction nommée est dans la maquette, ou listée dans le message « prévu en construction » avec la raison (règle de calcul, droits, envoi d'e-mail impossible en V1…). Une demande nommée qui manque sans explication est un défaut de cadrage ;
    6. `npm run check:tache` vert, commit « Maquette : <nom> » ;
    7. message à l'utilisateur : la liste des modules avec leurs champs et leurs vues, ce qui est « prévu en construction », et comment voir la maquette (`npm run dev`, puis « Démonstration » ; ou `npm run build` et ouvrir le fichier de `dist/`). Puis **attendre**.
4. **Retours sur la maquette** : l'utilisateur dit ce qui convient et ce qui manque ; l'agent ajuste les modules maquette (champs, listes, modules en plus ou en moins), deux allers-retours au plus.
5. **Questions à confirmer** : un seul message reprenant les réponses « à confirmer » qui comptent (rôles et droits, règles et calculs par module, import Excel, profil D0, contrôles D4, déploiement D5, données personnelles et contacts D6, sobriété D7, rapport qualité D8, mode de construction), défauts proposés, puis « Je valide » ou corrections.
6. **Suite identique au cadrage complet** (« Après validation »), **sans réappliquer la variante** (déjà faite à l'étape 3) : documents, tâches, plan. Les tâches Fxx **partent de la maquette** (« Partir du module maquette `src/modules/<id>` : compléter champs, règles, droits, tests ») ; `MAQUETTE = false` dans `marque.ts` à la validation.

## Mode accéléré (fiche `CADRAGE.md` remplie)

Si `CADRAGE.md` à la racine contient au moins le bloc A, B1 et B4, ne pose pas les 3 tours : en **un seul message**, reformule le besoin en 5 lignes, liste les réponses reprises, pose **uniquement** les questions manquantes ou incohérentes (avec défauts), présente la variante recommandée, le découpage en modules avec, pour chacun, champs clés, statuts, vues, règles, liens et Excel (contenu du tour 2), les lots et le mode de construction (contenu du tour 3). Attends « Je valide » ou des corrections ; un second message au plus. Les sorties attendues (REPONSES.md, documents, tâches) sont **identiques** au mode normal.

## Règles de conduite

1. **Un tour = un message**, puis tu t'arrêtes et tu attends la réponse. Tu ne codes rien pendant le cadrage.
2. Questions **numérotées**, regroupées par bloc, 15 au maximum par tour.
3. **Chaque question a une proposition par défaut** entre crochets, fondée sur ce que tu sais déjà : l'utilisateur peut répondre « OK pour tout sauf A4 : … ». Pour les choix fermés, propose 2 à 4 options lettrées, la recommandée en premier.
4. Avant les tours 2 et 3, **reformule en 5 lignes** ce que tu as compris, puis pose seulement ce qui manque.
5. **Lis d'abord les documents joints** ou présents dans `docs/references/` (Excel, blueprints, captures, maquettes) et appuie tes propositions dessus (colonnes, statuts, listes de valeurs, volumes). Ne copie jamais de données personnelles réelles dans le dépôt.
6. **Ne repose pas une question déjà répondue** : si la description de départ ou un document donne déjà la réponse, reprends-la comme proposition par défaut (« [d'après votre description : …] »).
7. Consigne chaque réponse dans `docs/cadrage/REPONSES.md` (tour, numéro, question, réponse, défaut accepté ou non).
8. Après le tour 3, si un point bloquant reste ambigu, pose **une seule** question complémentaire ; sinon tranche par l'option recommandée et note-le dans `docs/DECISIONS.md`.

## Tour 1 — Socle technique et vision

### Bloc A · Socle technique et style (questions à choix, 9 au maximum)

| # | Question | Options type |
|---|---|---|
| A1 | Où les utilisateurs travailleront-ils ? | réseau de l'entreprise sur PC · aussi en télétravail (VPN) · aussi sur mobile ou depuis l'extérieur |
| A2 | Combien de personnes au total, et combien saisissent en même temps ? | nombres |
| A3 | Les données peuvent-elles être hébergées hors de l'entreprise (cloud européen) ? | non · oui après validation DSI · oui |
| A4 | Infrastructure disponible ? | uniquement un dossier partagé · une machine ou un serveur interne pour Node.js · aucune, cloud accepté |
| A5 | Connexion souhaitée ? | comptes propres à l'application · compte Microsoft de l'entreprise (SSO) |
| A6 | Besoins d'automatismes ? | aucun · e-mails ou rappels automatiques · traitements planifiés |
| A7 | Niveau de confidentialité ? | tous les membres d'un espace voient tout · droits fins par enregistrement |
| A8 | Langue, apparence ? | français, charte par défaut · couleur principale et logo fournis · **charte Orange** (application pour le groupe Orange : `docs/socle/CHARTE-ORANGE.md` ; exigences internes Orange vérifiables seulement sur documents fournis) · thème par défaut Classique ou Glassy (l'administrateur peut changer ensuite) · clair / sombre au choix de chaque utilisateur ou imposé |
| A9 | Style visuel et animation ? | sobre et précis · moderne et vivant (recommandé) · expressif ; fonds animés oui / non ; références appréciées |

### Bloc B · Vision et fonctionnalités

**Si la description de départ ne liste pas déjà les fonctionnalités, la question B4 est obligatoire et posée en premier dans ce bloc.**

| # | Question |
|---|---|
| B1 | Nom de l'application et phrase d'objectif (« Permettre à … de … afin de … ») |
| B2 | Outil ou fichier remplacé, et ce qui ne va pas aujourd'hui |
| B3 | Profils d'utilisateurs : qui saisit, qui consulte, qui décide |
| B4 | **Liste des fonctionnalités attendues** (une ligne par besoin, même en vrac) |
| B5 | Priorités : indispensable pour la v1, ce qui peut attendre |
| B6 | Données existantes à reprendre (joindre des exemples), volumes, années d'historique |
| B7 | Un seul espace de travail, ou plusieurs séparés (projets, clients, sites…) |
| B8 | Restitutions : tableaux de bord, exports, impressions, présentations en comité |

### Après les réponses au tour 1

1. **Variante** : applique la règle de `docs/socle/VARIANTES.md` et présente la variante recommandée avec ses raisons et les deux autres options.
2. **Découpage en modules** (tableau : module · rôle · entités principales · vues proposées d'après `docs/socle/CATALOGUE_VUES.md` · dépendances).
3. Ces deux propositions ouvrent le message du tour 2, avant ses questions.

## Tour 2 — Détail par module

Pour **chaque module** proposé (validé ou corrigé), 4 à 6 questions avec défauts :

| Thème | Question type |
|---|---|
| Entités et champs | Champs clés (obligatoires, listes de valeurs, identifiant lisible `PREFIXE-001`) |
| Cycle de vie | Statuts, transitions, regroupements (phases), qui peut faire quoi |
| Vues | Lesquelles parmi le catalogue et ce qu'on y fait (glisser, éditer en ligne, filtrer) |
| Règles et calculs | Indicateurs, alertes, retards, échéances, charges, seuils, automatismes (selon la variante) |
| Liens | Avec les autres modules, effets en cascade |
| Import / export | Onglets et colonnes à reprendre, format d'export (dont « même format que le fichier d'origine ») |

## Tour 3 — Arbitrages et validation

1. **Décisions** : points ouverts avec option recommandée (A/B/C), dont la **confirmation de la variante**.
2. **Lots** : ordre de construction (tableau : lot · modules · ce qui sera démontrable à la fin du lot). Le lot 0 est toujours le socle.
3. **Profil de construction (D0)** : Essentiel · Standard · Complet, recommandé selon `docs/socle/PROFILS.md` (nombre de modules, d'utilisateurs, exigences visuelles, A10). Il fixe les tâches du socle retenues, la fréquence des relectures et des passes de design, donc la consommation de crédits. Écrit dans `package.json` « profil » (champ protégé) et `docs/DECISIONS.md`.
4. **Contrôles optionnels (D4)** : tests de performance (A à chaque fin de lot · B à la demande · C jamais ; B par défaut, A si plus de 5 000 éléments annoncés en B6) et mutation testing des règles métier (A à chaque fin de lot · B en finition seulement · C à la demande ; C par défaut : contrôle long, à lancer avant une livraison importante ou quand une règle métier sensible change). Le choix est écrit dans `package.json` « controles » (champ protégé) et dans `docs/DECISIONS.md`.
5. **Données personnelles et conformité (D6)** : personnes concernées, données traitées (d'après le modèle de données), finalité (reprise de B1), base légale (intérêt légitime par défaut pour un outil interne), données sensibles (à éviter : jamais de motif médical dans un commentaire), conservation du journal (24 mois) et des comptes désactivés (12 mois), responsable du traitement, DPO, référent accessibilité. Méthode : `.github/skills/conformite/SKILL.md`. Écrit dans `src/conformite.json` ; un contact inconnu reste « à confirmer » (bloquant seulement en finition).
6. **Sobriété numérique (D7)** : utilité de chaque module (le retirer s'il ne sert à personne : la fonctionnalité la plus sobre est celle qu'on ne construit pas), fréquence d'usage, volumes (B6), durée de vie de l'application et des données, apparence : **A** standard (recommandé : style retenu en A8, décors et transparence réglables par l'administrateur) · **B** mode sobre par défaut (sans halos ni décors animés, surfaces opaques ; pour une application ouverte toute la journée ou un parc ancien). Budgets par écran (taille du DOM, requêtes, poids, mesurés en fin de lot) : défauts du kit, à abaisser si l'application est simple. Écrit dans `package.json` « sobriete » (champ protégé : `mode` « standard » ou « sobre », `domMax`, `requetesMax`, `poidsMo`), dans `MODE_SOBRE_PAR_DEFAUT` de `src/core/themes/sobriete.ts` (`true` en B ; `npm run conformite` vérifie l'accord des deux) et dans `docs/DECISIONS.md` (D07). Un module retiré ou reporté est noté dans `docs/DECISIONS.md`.
7. **Rapport qualité intégré (D8)** : **A** non (recommandé par défaut : rien n'est ajouté à l'application ; le rapport `reports/qualite.json` et la fiche RSE restent produits à chaque fin de lot) · **B** oui : écran **Administration › Qualité** réservé aux administrateurs (radar des 8 domaines : sécurité, RGPD, accessibilité, sobriété, compatibilité, dépendances, robustesse, qualité du code ; priorités et préconisations ; empreinte carbone estimée), alimenté par le dernier contrôle de fin de lot et intégré à chaque livraison (`npm run deployer`). Le rapport est inclus dans le fichier livré : sans donnée personnelle, mais lisible par qui ouvre ce fichier (il décrit l'état de sécurité de l'application). Écrit dans `docs/DECISIONS.md` (D08).
8. **Mode de construction** : **A** autonome jusqu'au bout · **B** pause et compte rendu à la fin de chaque lot (recommandé pour un premier projet). Les modèles des agents sont déjà choisis (question M).
   **Construction parallèle** (v17), question posée **après** la création des tâches (point « Après validation »), à proposer seulement avec Claude Code ou claude.ai (Copilot : toujours séquentiel) et seulement si `npm run plan:vagues`, lancé sur les tâches créées, conclut « Le mode parallèle est utile » : **séquentielle** (défaut) · **parallèle, jusqu'à 3 Constructeurs** (chacun dans son espace de travail ; même qualité, mêmes contrôles ; délai réduit selon l'estimation de l'outil, consommation d'IA environ 3 fois plus forte). Si l'outil le juge inutile, le dire en une ligne sans poser la question. Choix noté en D02 et, s'il est parallèle, dans `package.json` : `"construction": { "parallele": 3 }`.
9. **Validation finale** : « Je valide » ou corrections.

## Après validation — mise en place et génération (toujours sans coder de fonctionnalité)

1. `node tools/appliquer-variante.mjs <v1|v2|v3>` (sauf en cadrage express : déjà fait) puis `npm install`, puis, si D8 = B, `npm run module-optionnel -- qualite`, et `npm run check` (doit rester vert). Le module installé ne se modifie jamais à la main (`npm run garde-fous` le compare à `modules-optionnels/qualite/`).
2. Générer à partir de `docs/templates/` :

| Fichier | Contenu attendu |
|---|---|
| `docs/SPEC.md` | Objectif, utilisateurs, rôles et droits (matrice), modules et écrans détaillés |
| `docs/DATA_MODEL.md` | Une collection par entité, types TypeScript complets, module propriétaire |
| `docs/BUSINESS_RULES.md` | Toutes les règles, numérotées, avec exemples chiffrés (deviennent des tests) |
| `docs/DECISIONS.md` | D01 variante, mode de construction, apparence, langue, espaces, décisions du tour 3 |
| `docs/EXCEL.md` | Contrat d'import / export par fichier et onglet (si besoin) |
| `plan/tasks/Fxx-*.md` | Une ou plusieurs tâches **par module**, tranches verticales complètes (`TASK.template.md`). « Dépend de » : seulement les tâches dont la tâche utilise réellement les données, les règles ou les écrans (jamais « la tâche précédente » par habitude) ; « Socle touché » : `aucun`, ou les fichiers hors du module. Puis `npm run plan:vagues` : il montre les tâches réalisables en même temps |
| `plan/PROGRESS.md` | Cadrage coché, lot 0 socle **limité aux tâches du profil** (`docs/socle/PROFILS.md`), lots fonctionnels, lot « Finition visuelle » (S13–S17) si thèmes avancés retenus, Z01 |
| `package.json` | `name`, `description`, `appFile` ; nom de l'application dans `src/core/app/marque.ts` |
| `src/conformite.json` puis `docs/conformite/` | D6 (méthode : skill `conformite`), puis `npm run conformite` **après** le nom de l'application : registre RGPD, déclaration d'accessibilité, grille RGAA, auto-évaluation RGESN, fiche RSE (à relancer après tout changement de D6 ou du nom ; `check:lot` vérifie qu'ils sont à jour) |
| `DESIGN.md`, `PRODUCT.md` (racine) | Système de design proposé avec ui-ux-pro-max d'après A8, A9 et le type de produit, adapté aux contraintes du socle (voir `.github/skills/interface-socle/SKILL.md` § 2) ; contexte produit pour impeccable |

Découpage d'un module : une tâche par **tranche verticale utilisable** (données + règles + écran + tests), jamais « tout le domaine » puis « tout l'écran ». Module simple = 1 tâche ; module riche = 2 à 4 tâches.

**Exécutant de chaque tâche** (champ `**Exécutant**` du gabarit, obligatoire) : **Expert** si la tâche touche les droits ou la sécurité, une migration ou une reprise de données, un calcul métier à règles imbriquées (montants, échéances, capacités), la concurrence ou la synchronisation, ou une intégration externe ; **Constructeur** sinon. Avec la raison en quelques mots. En pratique : une à trois tâches Expert pour une application courante ; au-delà, revoir le découpage plutôt que tout marquer Expert. Le résumé de fin de cadrage liste les tâches Expert.

2 bis. **Construction parallèle** (Claude Code ou claude.ai seulement) : `npm run plan:vagues`. S'il conclut « Le mode parallèle est utile », poser la question de la construction parallèle (point 8 du tour 3) en une ligne, défaut séquentiel ; sinon le dire en une ligne. Choix noté en D02 (et `package.json` « construction », champ protégé : demande dans `plan/GARDE-FOUS.md`).
3. Commit `Cadrage : <nom>`, résumé (variante, modules, lots, nombre de tâches dont les tâches Expert, mode de construction, modèles des agents), puis l'indication de l'agent de construction : **Constructeur** (modèle choisi à la question M), dans une nouvelle conversation (ou `/construire-application`). La construction ne se fait pas dans la conversation du cadrage.
