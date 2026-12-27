# Mode opératoire — lancer le kit avec GitHub Copilot

Durée : 10 minutes d'installation, 15 à 30 minutes de réponses au cadrage, puis l'agent construit seul.
Fonctionnement détaillé : `docs/GUIDE.md`.

---

## Démarrage rapide

| Votre outil | Vous faites | L'IA fait |
|---|---|---|
| **Application GitHub Copilot** (v24.6, rien à lancer soi-même) | 1. Créer un dossier et y glisser le zip (Explorateur Windows), ou créer le dépôt avec « Use this template » sur le dépôt modèle du kit. 2. Nouvelle session sur ce dossier : **Computer**, **worktree désactivé**, agent par défaut. 3. Coller le texte de `PROMPT-DEMARRAGE.txt` (aussi dans la page de la version sur GitHub). 4. Approuver les commandes proposées ; donner nom et e-mail si l'agent les demande. 5. Nouvelle session : **+ › Agent › Cadreur**, « Bonjour ». 6. Répondre au cadrage | Dézippe à la racine, range le zip dans `.kit/`, installe, contrôle, premier commit et envoi sur GitHub ; puis cadre et construit |
| **VS Code + Copilot** (1.106 ou plus) | 1. Dézipper dans un dossier vide. 2. Double-cliquer sur `demarrer.cmd` (il vérifie les prérequis et propose de les installer). 3. VS Code s'ouvre : faire confiance au dossier, puis se connecter à Copilot (première fois). 4. Dans le chat, choisir l'agent **Cadreur** et écrire « Bonjour ». 5. Répondre au cadrage, puis cliquer **Lancer la construction**. 6. En fin de lot : **Passe de design**, **Relire le lot**, puis **Continuer la construction** | Installe et contrôle, cadre, écrit le plan, construit (Sonnet), soigne le design et fait relire (Opus) |
| **Claude Code** | 1. Dézipper dans un dossier vide. 2. Double-cliquer sur `demarrer.cmd` (il vérifie Node et Git et propose de les installer). 3. Ouvrir Claude Code dans ce dossier. 4. Faire confiance au dossier et se connecter (première fois). 5. Écrire « Bonjour ». 6. Répondre au cadrage, puis « oui » à « On lance la construction ? » | Lance `npm run demarrer`, cadre, puis confie la construction et les relectures à ses sous-agents |
| **claude.ai + GitHub** (rien à installer) | 1. Créer un dépôt privé sur github.com. 2. Y déposer le zip (Add file › Upload files). 3. Ouvrir claude.ai/code (la première fois : relier GitHub et autoriser Claude sur le dépôt), choisir le dépôt. 4. Écrire « Dézippe le zip du kit à la racine du dépôt, supprime le zip, committe et pousse sur main » (si une demande de fusion s'ouvre : Merge sur GitHub). 5. Nouvelle session : « Bonjour ». 6. Répondre, puis « oui » | Comme Claude Code, dans un espace de travail distant ; pousse sur GitHub après chaque tâche. V1 : vous envoie le fichier de l'application à copier dans le dossier partagé |

Livraison en V2 ou V3 : dites « déploie » ; l'IA lance `npm run deployer:github` et GitHub vous demande d'approuver (un clic) avant toute mise en ligne. Les sections suivantes détaillent chaque étape.

### Si GitHub Actions est désactivé sur votre dépôt (v24.6)

Certaines organisations désactivent ou restreignent GitHub Actions. Le contrôle « Qualité » ne tourne alors pas : GitHub peut l'afficher en rouge, mais ce n'est pas un défaut de votre application. `npm run ci:etat` (ou l'agent) l'affiche comme **« non exécuté »**. Dans ce cas : la référence est le contrôle local `npm run check:lot`, lancé par l'agent en fin de lot ; les garde-fous se valident dans le chat (phrase avec le code du résumé) ou au terminal, pas par GitHub ; demandez à l'administrateur de l'organisation d'autoriser Actions pour retrouver le contrôle à chaque demande de fusion.

## 0. Pourquoi utiliser ce socle

### Ce que vous obtenez

| Bénéfice | Concrètement |
|---|---|
| **Une application complète, pas un prototype** | Chaque fonctionnalité est livrée entière : données, règles de gestion, écrans, tests. Rien n'est coché tant que la liste de contrôle « terminé » n'est pas respectée : pas de bouton sans effet ni d'écran à moitié fini. |
| **Démarrage rapide** | 10 minutes d'installation, puis un **cadrage express** (3 questions) et une **maquette cliquable** environ 10 minutes plus tard ; ou un cadrage en un échange si la fiche `CADRAGE.md` est remplie. Le socle technique (connexion, droits, sauvegardes, Excel, administration) est déjà codé et testé. |
| **Peu de temps de votre part** | Vous répondez à des questions qui ont déjà une réponse proposée ; en mode par lot, vous relisez un compte rendu à chaque étape. |
| **Hébergement adapté à votre contexte** | Trois variantes prêtes : un fichier HTML sur un dossier partagé (aucun serveur), un serveur interne, ou le cloud Supabase. Le même socle déjà codé et testé dans les trois ; l'agent recommande la bonne d'après vos contraintes. On peut en changer plus tard sans réécrire les fonctionnalités. |
| **Mise en production à la demande** | Si vous le choisissez au cadrage (D5) : une commande ou un bouton GitHub déploie la version après tous les contrôles, en gardant la précédente pour un retour arrière. |
| **Interface professionnelle** | Skills de design intégrés (ui-ux-pro-max, impeccable, motion-design) : système de design sur mesure, graphiques, indicateurs animés, transitions, fonds animés, thèmes clair et sombre, accessibilité. Une passe de design est faite à chaque lot. |
| **Données protégées** | Contrôle des modifications simultanées, historique complet de chaque objet, sauvegardes automatiques, restauration ciblée (un objet, une collection, une date). Aucune donnée réelle ni aucun secret dans le dépôt. |
| **Reprise de l'existant Excel** | Import guidé de vos fichiers (correspondance des colonnes, contrôles, fusion) et export au format d'origine, pour pouvoir revenir à Excel. |
| **Maintenance facile** | Un dossier par fonctionnalité, frontières vérifiées automatiquement : une évolution touche un seul module sans casser le reste. Ajouter une fonctionnalité plus tard : une commande. |
| **Qualité vérifiée en continu** | Typage strict, tests automatiques, contrôle des frontières entre modules et tests dans le navigateur à chaque tâche ou fin de lot ; historique Git complet, une étape par commit. |
| **Coût maîtrisé** | L'agent lit seulement ce dont il a besoin (tâche, module, instructions ciblées) ; Opus pour le cadrage, Sonnet pour la construction. |
| **Réutilisable** | Le même kit sert pour toutes vos applications : mêmes règles, même qualité, même façon de les maintenir. |

### Comparé aux autres approches

| | Excel partagé | Outil du marché (no-code, SaaS) | Développement classique | **Ce socle** |
|---|---|---|---|---|
| Délai | Immédiat | Jours | Semaines à mois | **Jours** (maquette cliquable en ≈ 15 min) |
| Adapté à votre métier | Partiellement | Selon l'outil | Oui | **Oui** |
| Plusieurs personnes en même temps | Conflits fréquents | Oui | Oui | **Oui, sans perte** |
| Historique et sauvegardes | Limités | Selon l'offre | À développer | **Inclus** |
| Données hors de l'entreprise | Non | Souvent | Au choix | **Au choix (V1, V2 ou V3)** |
| Coût | Faible | Abonnement par utilisateur | Élevé | **Faible (agent + éventuel hébergement)** |
| Évolutions | Fragiles | Limitées par l'outil | Coûteuses | **Une commande, module par module** |

### Quand ce n'est pas le bon outil

Fonctionnement entièrement hors ligne avec synchronisation complexe, calculs très lourds, intégration à un logiciel sans API, application grand public à fort trafic : ces cas sont signalés au cadrage et traités par une solution dédiée.

### Stack technique

La stack dépend de la **variante d'hébergement** choisie au cadrage, pas du profil : Essentiel, Standard et Complet utilisent la même stack (le profil change seulement les thèmes, les relectures et les contrôles optionnels).

| Couche | Commun | V1 · Local | V2 · Serveur interne | V3 · Supabase |
|---|---|---|---|---|
| Interface | React 18, TypeScript, Vite, Tailwind | Un seul fichier HTML | Servie par Fastify | Hébergée sur le web |
| Données | Validation Zod, dépôt du socle | Fichiers JSON | SQLite | PostgreSQL avec sécurité par ligne |
| Serveur | — | Aucun | Node.js et Fastify | Supabase |
| Connexion | Comptes du socle | Comptes locaux | Vérifiée par le serveur | Supabase Auth |
| Qualité | Vitest, Playwright, axe, ESLint, Prettier, secretlint | Idem | Idem | Idem |
| Déploiement (D5) | `npm run deployer`, à la demande | Copie dans le dossier partagé | Poste et/ou bouton GitHub | Poste et/ou bouton GitHub, site sur Vercel ou Netlify |

Détail des versions : `docs/GUIDE.md`, section « Stack technique ».

---

## 1. Prérequis (une seule fois par poste)

| Outil | Vérification (dans un terminal) | Où l'obtenir |
|---|---|---|
| Node.js 20 ou plus | `node -v` → `v20…` ou plus | https://nodejs.org (version LTS) |
| Git (Git for Windows : il fournit aussi Git Bash, qui exécute les garde-fous de l'agent dans Claude Code) | `git --version` ; nom et e-mail Git : demandés par `demarrer.cmd` s'ils manquent | https://git-scm.com |
| VS Code 1.106 ou plus (boutons de passage entre agents) | `code --version` | https://code.visualstudio.com |
| Extension GitHub Copilot + Copilot Chat, connectée à votre compte | Icône Copilot en bas de VS Code | Marketplace de VS Code |

Inutile de les vérifier à la main : au lancement, `demarrer.cmd` (ou `npm run demarrer`) contrôle les quatre, propose d'installer ce qui manque (sous Windows, avec winget et votre accord ; l'extension par VS Code) ou indique où le trouver. Seule la connexion à Copilot reste à faire. VS Code et Copilot ne servent qu'au parcours VS Code. La discussion Copilot du site GitHub ne remplace pas VS Code : elle ne lance aucune commande.

Selon votre outil et votre poste :

| Point | Pourquoi | Que faire |
|---|---|---|
| Claude Code (parcours Claude Code seulement) | Il n'est pas installé avec VS Code | L'installer : https://docs.claude.com/en/docs/claude-code/setup (sous Windows, Git for Windows est nécessaire) |
| Modèles Copilot autorisés | Opus 5.5 et Sonnet 5.5 doivent être activés par l'administrateur Copilot de l'entreprise | Sinon les agents prennent Opus 5 ou Sonnet 5 d'eux-mêmes ; demandez l'activation si besoin |
| Proxy d'entreprise | Il peut bloquer le téléchargement des dépendances | `demarrer.cmd` affiche la marche à suivre en cas d'échec (adresse du proxy et certificat à demander au support) |

En plus, selon la variante retenue au cadrage :

| Variante | Pour développer | Pour mettre en service |
|---|---|---|
| V1 · Local | Rien de plus | Un dossier partagé accessible aux utilisateurs |
| V2 · Serveur interne | Rien de plus (SQLite est installé par `npm install`) | Une machine ou un serveur interne avec Node.js 20 ou plus ; pour déployer depuis une conversation : dépôt GitHub avec l'environnement « production » qui exige votre approbation (Settings › Environments › Required reviewers) |
| V3 · Supabase | Un projet Supabase (URL et clé publique dans `.env.local`, jamais dans Git) | Un hébergement web et le projet Supabase en production ; pour déployer depuis une conversation : même réglage GitHub qu'en V2 (environnement « production » avec relecteur requis) |

## 2. Préparer le dossier

1. Créez un dossier vide au nom de l'application (ex. `C:\Projets\suivi-contrats`), **hors OneDrive** de préférence.
2. Sous Windows, avant de dézipper : clic droit sur le zip › Propriétés › cochez **Débloquer** › OK (sinon Windows avertit à chaque script).
3. Dézippez `kit-socle-application-v14.zip` **à la racine** de ce dossier : on doit y voir directement `demarrer.cmd`, `README.md`, `docs\`…
4. Déposez vos exemples **anonymisés** (Excel, captures, maquettes) dans `docs\references\`.
5. Les fichiers contenant des **données réelles** vont dans `fixtures\prives\` (jamais envoyés sur Git).
6. **Recommandé : remplissez `CADRAGE.md`** (10 minutes). Le cadrage se fait alors en un seul échange au lieu de trois.

## 3. Installer et vérifier

Double-cliquez sur **`demarrer.cmd`**. Il :
- vérifie les prérequis et propose d'installer ce qui manque ;
- demande votre nom et votre e-mail Git s'ils manquent (une seule fois par poste) ;
- installe les dépendances (quelques minutes la première fois) ; en cas d'échec, explique le réglage du proxy d'entreprise ;
- lance `npm run check` (doit finir par « fichier autonome ») ;
- fait le premier commit ;
- ouvre VS Code sur le dossier.

**Si le poste bloque `demarrer.cmd`** : ouvrez un terminal dans le dossier et tapez :
```
git config --global user.name "Prénom Nom"
git config --global user.email "vous@entreprise.fr"
git init -b main
npm install
npx playwright install chromium
npm run check
git add -A
git commit -m "Kit socle"
code .
```
puis passez à la section 4.

## 4. Lancer le cadrage

1. Dans VS Code : **Ctrl+Alt+I** (chat Copilot).
2. En bas du chat : mode **Agent**.
3. Nouvelle conversation (**+**).
4. Dans la liste des agents (en bas du chat, là où s'affiche « Agent »), choisissez **Cadreur** : son modèle, **Claude Opus 5.5** (à défaut : Claude Opus 5), est appliqué automatiquement.
5. Écrivez **« Bonjour »** (ajoutez si vous le souhaitez votre besoin et vos fonctionnalités en vrac), puis **Entrée**. Autre possibilité dans les versions de VS Code qui l'acceptent : taper `/cadrer-application <votre besoin>`.
6. Si l'agent Cadreur n'apparaît pas dans la liste (VS Code trop ancien) : restez sur « Agent », choisissez vous-même **Claude Opus 5.5** dans le sélecteur de modèle, puis écrivez « Bonjour ».

## 5. Répondre au cadrage

**Première question : les modèles d'IA des agents (M).** L'agent confirme l'outil (GitHub Copilot, Claude Code ou claude.ai) et montre le modèle recommandé de chaque agent. Répondez **A** pour les garder (recommandé) ou **B** pour choisir, agent par agent, parmi les modèles adaptés à son rôle, ou en saisir un autre (voir § 9). Après le récapitulatif et votre « Je valide », validez les fichiers protégés : `npm run garde-fous:valider "Modèles des agents"` (un code à recopier).

L'agent propose ensuite : **A cadrage express** ou **B cadrage complet**.

**Cadrage express (A)** : pour voir vite à quoi ressemblera l'application.

1. Répondez aux 3 questions : le but et les objets gérés, les utilisateurs, l'hébergement.
2. Environ 10 minutes plus tard, l'agent annonce la **maquette** : ouvrez-la (`npm run dev` puis « Démonstration »). Elle reprend tout ce que vous avez nommé : listes et fiches, Kanban, calendrier, indicateurs et graphiques, export Excel, notifications, liens entre objets, données fictives réalistes et vos couleurs ; ce qui ne peut pas y être (calculs, droits, envoi d'e-mails…) est listé « prévu en construction ». Un bandeau « Maquette » rappelle que les règles ne sont pas encore codées.
3. Dites ce qui convient et ce qui manque (champs, listes de valeurs, écrans) ; l'agent ajuste.
4. Confirmez en un message les réponses proposées par défaut (rôles, règles, Excel, profil, déploiement, données personnelles et contacts RGPD, sobriété), puis **« Je valide »**. La construction part de la maquette.

**Cadrage complet (B)** :

**Si vous avez rempli `CADRAGE.md`** : un seul message de l'agent (questions manquantes + variante + modules + lots + mode) ; répondez par vos corrections ou **« Je valide »**. Sinon :

| Tour | L'agent demande | Vous répondez |
|---|---|---|
| 1 | Bloc A socle technique (où, combien, cloud, infrastructure, connexion, automatismes, confidentialité, apparence) + bloc B vision et fonctionnalités | « OK pour tout sauf A3 : … B4 : … » |
| Fin du tour 1 | Variante recommandée (V1 local / V2 serveur / V3 Supabase) + découpage en modules | Accord ou correction, dans la réponse au tour 2 |
| 2 | Détail par module : champs, statuts, vues, règles, liens, Excel | « OK sauf … » |
| 3 | Arbitrages, données personnelles et contacts (D6 : RGPD, accessibilité), sobriété (D7 : modules vraiment utiles, mode standard ou sobre), rapport qualité intégré (D8, optionnel), ordre des lots, mode de construction (A autonome / B par lot) | Choix + **« Je valide »** |

L'agent installe alors la variante, génère la spécification, les tâches et les documents de conformité (`docs/conformite/` : registre RGPD, déclaration d'accessibilité, grille RGAA, écoconception, fiche RSE), fait un commit, puis vous indique de passer à l'agent **Constructeur** pour la construction.

## 6. Lancer la construction

1. **Nouvelle conversation** (**+**), agent **Constructeur** dans la liste des agents (modèle choisi au cadrage appliqué automatiquement, Claude Sonnet 5.5 par défaut), puis écrivez **« Construis »** et **Entrée**. Autre possibilité : `/construire-application`. Sans agents dans la liste : choisissez le modèle du Constructeur (`npm run modeles`) et collez le bloc « construire-application » de `PROMPTS.md`.
2. Les tâches à risque désignées au cadrage (champ « Exécutant : Expert ») et les tâches qui échouent deux fois sont confiées au sous-agent **Expert** (Claude Opus 5.5) quand VS Code l'accepte. VS Code peut refuser un sous-agent plus coûteux que le modèle en cours : en mode par lot, l'agent vous demande alors d'ouvrir une conversation avec l'agent **Expert** pour cette tâche, puis de revenir au Constructeur ; en mode autonome, il réalise lui-même une tâche marquée Expert (avec des tests renforcés, signalée pour la relecture) et note une tâche en échec répété dans `plan/BLOCKERS.md` avant de continuer.
3. Laissez travailler. Chaque tâche se termine par une vérification rapide, un commit `S00:` (socle précodé, vérifié en une fois), `Sxx:` ou `Fxx:` et une case cochée dans `plan/PROGRESS.md` ; chaque lot se termine par une vérification complète (build + tests navigateur).
4. En fin de lot : d'abord la **passe de design** par l'agent **Designer** (Claude Opus 5.5 : critique, corrections, accessibilité des écrans du lot), puis la vérification complète (`check:lot`, qui mesure aussi la sobriété de chaque écran et met à jour la fiche RSE `docs/conformite/FICHE-RSE.md` et le rapport qualité `reports/qualite.json`, affiché dans Administration › Qualité si vous l'avez choisi en D8, avec le bouton « Exporter en PDF » et l'avancement de l'audit RGAA saisi dans `docs/conformite/RGAA-AUDIT.json`), et enfin une **relecture indépendante**. Elle est confiée au sous-agent **Relecteur** (Claude Opus 5.5) quand VS Code l'accepte ; sinon, en mode par lot, l'agent vous demande d'ouvrir une nouvelle conversation avec l'agent **Relecteur** et de lui donner le numéro du lot (ou `/relire-lot <numéro>`) ; le rapport arrive dans `plan/relectures/`.
   Relancée sur le même code, cette vérification reprend son résultat au lieu de tout refaire : la relecture qui suit est donc plus rapide (règle complète : `docs/socle/TESTS.md`).
5. En mode B : à chaque fin de lot, lisez le compte rendu, testez si vous le souhaitez, répondez **« continuer »**.
6. **Construction parallèle** (option v17, Claude Code et claude.ai seulement, choisie au cadrage) : l'IA lance jusqu'à 3 Constructeurs en même temps sur des tâches indépendantes, chacun dans son propre espace de travail, puis fusionne et revérifie tout avant de cocher. Rien ne change pour vous : même commande, mêmes contrôles, mêmes relectures. `npm run plan:vagues` montre ce qui peut avancer en même temps et estime les délais, fusions vérifiées comprises : il ne conseille le parallèle que s'il fait gagner au moins 15 min et 30 %, ce qui suppose de longues tâches indépendantes et une machine puissante (essai v17 : aucun gain sur 5 tâches courtes, consommation d'IA environ 3 fois plus forte). Le séquentiel reste donc le cas normal. Avec Copilot, la construction reste séquentielle.

### Déployer l'application (si choisi en D5)

Le choix fait au cadrage vous est rappelé à la livraison (tâche S10) : vous le confirmez ou le changez. Le déploiement réel est toujours lancé par vous ; l'agent ne fait que l'essai à blanc.

1. Renseignez les accès dans `.env.local` (jamais commité) ou dans les secrets GitHub, comme indiqué dans `docs/socle/DEPLOIEMENT.md`.
2. Vérifiez le plan : `npm run deployer -- --essai` (rien n'est modifié).
3. Déployez : `npm run deployer` (ou le bouton « Déployer » de GitHub, en tapant DEPLOYER). Le code doit être commité ; tous les contrôles repassent ; vous confirmez.
4. En cas de souci : `npm run deployer -- --retour` remet la version précédente (en V3, le site seulement : la base ne revient pas en arrière).

| Variante | Ce qui est déployé | Lancement | Versions gardées |
|---|---|---|---|
| V1 · Local | Le fichier HTML dans le dossier partagé | Depuis le poste | 10 |
| V2 · Serveur | L'application et le serveur sur la machine, service redémarré | Poste et/ou bouton GitHub (si GitHub joint le serveur) | 5 |
| V3 · Supabase | Les migrations de la base, puis le site sur Vercel ou Netlify | Poste et/ou bouton GitHub | Le site, sur le poste |

## 7. Suivre et tester

| Pour… | Faire |
|---|---|
| Voir l'avancement | Ouvrir `plan/PROGRESS.md` |
| Voir les blocages et ce qui vous revient | Ouvrir `plan/BLOCKERS.md` (section « Actions utilisateur ») |
| Tester l'application | `npm run build`, puis ouvrir `dist\<nom>.html` ; ajouter `#/demo` à la fin de l'adresse pour les données fictives. En V2 : `npm run serveur` puis http://localhost:3000 |

## 8. Incidents courants

| Situation | Que faire |
|---|---|
| L'agent s'arrête ou la session se ferme | Nouvelle conversation, agent **Constructeur**, « Construis » : il reprend à la première case non cochée |
| L'agent demande « Continuer ? » sans arrêt | Vérifier que `.vscode\settings.json` est présent et que le dossier ouvert est bien la racine du kit |
| Une tâche échoue deux fois | Sous-agent Expert (Opus 5.5) si VS Code l'accepte ; sinon l'agent vous demande d'ouvrir une conversation avec l'agent **Expert** pour cette tâche, puis de revenir à l'agent **Constructeur** |
| Opus 5.5 ou Sonnet 5.5 absent | Modèle non activé par votre administrateur Copilot : les agents prennent d'eux-mêmes Claude Opus 5 ou Claude Sonnet 5 |
| Vérifier le modèle utilisé | Il s'affiche sous chaque réponse du chat ; s'il ne correspond pas, mettez VS Code à jour (agents personnalisés et sous-agents requis) |
| Script PowerShell refusé (« n'est pas signé ») | Faire l'étape à la main (section 3) |
| « Windows a protégé votre ordinateur » au double-clic | Informations complémentaires › Exécuter quand même ; la prochaine fois, débloquez le zip avant de le dézipper (section 2) |
| `npm install` échoue (« ECONNREFUSED », « ETIMEDOUT », « SELF_SIGNED_CERT_IN_CHAIN ») | Proxy d'entreprise : suivez l'aide affichée par `demarrer.cmd` (adresse du proxy et certificat à demander au support), ou passez par un autre réseau ; ne désactivez jamais la vérification des certificats |
| « Git ne connaît pas votre identité » | Relancez `demarrer.cmd` : il demande votre nom et votre e-mail ; dans une conversation, donnez-les à l'IA |
| « déploie » refusé en V2 ou V3 | Sur GitHub : Settings › Environments › « production » › Required reviewers, ajoutez-vous, puis redemandez |
| Ajouter une fonctionnalité plus tard | `/ajouter-fonctionnalite <votre besoin>` |
| Une nouvelle version du kit est sortie | Section 10 |
| L'agent signale une demande dans `plan/GARDE-FOUS.md` | Mise à jour du kit en V1 : rien à faire, elle est comparée au kit publié. Autre changement : relisez le résumé qu'il montre, puis suivez sa dernière ligne (phrase dans une session Claude Code ouverte sur le dépôt, GitHub, ou `npm run garde-fous:valider "motif"` au terminal) ; refusez en annulant la modification |
| Valider sans terminal ni phrase | Le résumé indique la voie GitHub. En dernier recours, un Codespace : **Code › Codespaces › Create codespace on main**, `npm run garde-fous:valider "motif"`, recopiez le code affiché, `git push`, puis dites à l'IA « c'est validé » |
| Faire travailler l'agent en isolation (recommandé) | Moteur de conteneurs (Rancher Desktop, Podman Desktop ou Docker Desktop, à valider avec la DSI), extension VS Code « Dev Containers », puis « Rouvrir dans le conteneur ». Détails : `docs/socle/ISOLATION.md` |
| Mettre le projet sur GitHub | Remplacez `@VOTRE-COMPTE` dans `.github/CODEOWNERS`, puis activez la protection de branche « Require review from Code Owners » |
| L'agent demande la permission pour une commande | Normal : seules les commandes sûres (npm, git sans push, tests, lecture) passent seules. Lisez la commande avant d'accepter |
| Voir ce que l'agent a raté ou contourné | Ouvrir `plan/JOURNAL.md` et `plan/relectures/` |
| Voir la bibliothèque visuelle | `npm run dev`, puis `#/vitrine` à la fin de l'adresse (en développement seulement) ; sans rien installer : catalogue des interfaces (lien dans le mode opératoire en ligne) |
| Améliorer un écran qui vous déplaît | Dans le chat : « /impeccable polish <écran> » ou « /impeccable bolder <écran> » |

## 9. Modèle à utiliser

Le modèle est appliqué **automatiquement** par l'agent choisi dans la liste (fichiers `.github/agents/`, protégés) ; il s'affiche sous chaque réponse. Les modèles ci-dessous sont les **recommandations** : vous pouvez les changer au cadrage (question M) ou à tout moment en demandant « change le modèle de l'agent … » (ou `npm run modeles` dans un terminal), puis en validant les fichiers protégés.

| Phase | Agent | Modèle |
|---|---|---|
| Cadrage | **Cadreur** | **Claude Opus 5.5** (à défaut Opus 5) |
| Construction, ajout de fonctionnalité | **Constructeur** | **Claude Sonnet 5.5** (à défaut Sonnet 5) ; Opus 5.5 au choix pour une application critique : il fait alors lui-même les tâches Expert |
| Tâches à risque désignées au cadrage (droits, sécurité, migration, calculs, intégrations) et tâches en échec répété | **Expert** (sous-agent, ou choisi par vous) | **Claude Opus 5.5** |
| Design : passe de fin de lot, écrans clés ou sur mesure | **Designer** (sous-agent, ou bouton « Passe de design ») | **Claude Opus 5.5** |
| Relecture de lot | **Relecteur** (sous-agent, ou choisi par vous) | **Claude Opus 5.5** |

Claude Code : le modèle d'une commande ne vaut que pour la réponse en cours. Tapez `/model opus` avant le cadrage et `/model sonnet` avant la construction ; les sous-agents `expert`, `designer` et `relecteur` passent d'eux-mêmes sur Opus.
| À éviter | Auto (modèle variable), Haiku 5.5 (trop léger, jamais proposé), Fable 5.1 (jamais proposé : saisie manuelle seulement, coût très élevé, souvent désactivé en entreprise) |

**Ajouter un modèle** (par exemple un modèle qui vient de sortir, ou un modèle non-Claude de votre Copilot : GPT, Gemini…) : ajoutez une entrée dans `config/modeles.json` (nom dans chaque outil, niveau `eleve`, `moyen` ou `faible`, coût, `"teste": false`), puis validez le fichier (`npm run garde-fous:valider "Nouveau modèle"`). Il est alors proposé aux agents dont il atteint le niveau minimum, avec l'avertissement « non testé avec le kit ».

## 10. Mettre à jour l'application quand le kit évolue

Votre application garde dans `.kit/` la version du kit installée. Quand une nouvelle version sort :

1. Dans le chat, agent **Expert** : « mets à jour le kit » (ou `/mettre-a-jour-kit`).
2. L'IA récupère la dernière version publiée. Si elle n'y a pas accès, déposez le zip dans `.kit/arrivee/` (sur votre poste, ou sur GitHub : Add file › Upload files).
3. L'IA montre d'abord ce qui va changer, sans rien écrire : fichiers ajoutés, remplacés, fusionnés. Vos documents (cadrage, SPEC, décisions, plan) ne sont jamais touchés ; vos modules ne sont jamais remplacés (seules des adaptations décrites dans la note de version, comme un renommage de rôle, peuvent y être faites, et elles sont listées).
4. Pour chaque fichier du socle que votre projet a modifié et que le kit a aussi changé, elle vous propose : **A** garder votre version · **B** prendre celle du kit · **C** fusionner à la main.
5. Après votre accord, elle applique, relance tous les contrôles, corrige jusqu'au vert et committe. En cas de problème, retour arrière complet avant le commit.
6. En V1, les garde-fous sont validés par comparaison au kit publié ; l'IA envoie la branche, attend le contrôle vert et vous demande « Fusionner ? (oui / non) ». Vous répondez « oui », c'est tout. En V2 et V3, elle vous montre le résumé et la façon de valider vous-même.

Application créée avec un kit d'avant la v16 : la première fois, il faut aussi le zip de sa version d'origine, à déposer dans `.kit/`. Mise à jour garantie à partir de la v12.2 ; avant, repartir d'un kit neuf. Détails : `docs/socle/MISE-A-JOUR-KIT.md`.
