# Fiche de cadrage — à remplir AVANT le lancement (facultatif, mais fait gagner du temps)

Remplissez ce que vous savez, laissez vide le reste. L'agent reprend vos réponses, ne pose que les questions manquantes et vous présente le tout **en un seul tour** à valider. Les valeurs entre crochets sont les réponses par défaut : laissez-les si elles vous conviennent.

Conseil : déposez aussi vos exemples (Excel anonymisés, captures, maquettes) dans `docs/references/`.

---

## A · Socle technique

| # | Question | Votre réponse |
|---|---|---|
| A1 | Où travaillent les utilisateurs ? (réseau de l'entreprise sur PC / aussi en télétravail VPN / aussi sur mobile ou depuis l'extérieur) | [réseau de l'entreprise sur PC] |
| A2 | Combien de personnes au total ? Combien saisissent en même temps ? | |
| A3 | Les données peuvent-elles être hébergées dans un cloud européen ? (non / oui après validation DSI / oui) | [non] |
| A4 | Infrastructure disponible ? (uniquement un dossier partagé / une machine ou un serveur interne pour Node.js / aucune, cloud accepté) | [uniquement un dossier partagé] |
| A5 | Connexion ? (comptes propres à l'application / compte Microsoft de l'entreprise) | [comptes propres] |
| A6 | Automatismes ? (aucun / e-mails ou rappels automatiques / traitements planifiés) | [aucun] |
| A7 | Confidentialité ? (tous les membres d'un espace voient tout / droits fins par enregistrement) | [tous les membres voient tout] |
| A8 | Langue, couleur principale, logo (ou charte Orange : `docs/socle/CHARTE-ORANGE.md`), thème par défaut (Classique / Glassy), clair ou sombre ? | [français, charte par défaut, Classique, au choix de chaque utilisateur] |
| A10 | Thèmes avancés (catalogue de thèmes, décors animés, menus avancés, outils de thème) : non / oui | [non] |
| A9 | Style visuel ? (sobre et précis / moderne et vivant / expressif) · fonds animés sur connexion, accueil, présentation (oui / non) · applications ou sites dont vous aimez le style | [moderne et vivant, fonds animés oui] |

## B · Vision

| # | Question | Votre réponse |
|---|---|---|
| B1 | Nom de l'application et objectif (« Permettre à … de … afin de … ») | |
| B2 | Outil ou fichier remplacé, et ce qui ne va pas aujourd'hui | |
| B3 | Profils : qui saisit, qui consulte, qui décide | |
| B5 | Indispensable pour la v1 / peut attendre | |
| B6 | Données existantes à reprendre (fichiers, volumes, années d'historique) | |
| B7 | Un seul espace de travail, ou plusieurs séparés (projets, clients, sites…) ? | [plusieurs espaces] |
| B8 | Restitutions : tableaux de bord, exports, impressions, comités | |

## B4 · Fonctionnalités attendues (une ligne par besoin, en vrac)

- 
- 
- 

## C · Si vous avez déjà une idée des modules (facultatif)

| Module | Ce qu'il gère | Vues souhaitées (liste, fiche, kanban, gantt, calendrier, tableau de bord…) | Statuts / étapes | Règles ou calculs importants |
|---|---|---|---|---|
| | | | | |

## D · Construction

| # | Question | Votre réponse |
|---|---|---|
| D0 | Profil de construction (voir docs/socle/PROFILS.md) : Essentiel (petite application, le moins de crédits) / Standard / Complet | [Standard ; Essentiel si 3 modules au plus et 20 utilisateurs au plus] |
| D1 | Mode : A autonome jusqu'au bout / B pause et compte rendu à chaque fin de lot | [B] |
| D2 | Ordre de priorité des modules (le plus utile d'abord) | |
| D4 | Contrôles optionnels : tests de performance (A à chaque fin de lot / B à la demande / C jamais) ; mutation testing des règles métier (A à chaque fin de lot / B en finition seulement / C à la demande) | [performance B (A si plus de 5 000 éléments) ; mutation C] |
| D5 | Déploiement automatique, toujours à la demande (voir docs/socle/DEPLOIEMENT.md après application de la variante) : A non, livraison à la main / B oui, depuis le poste (`npm run deployer`) / C oui, bouton GitHub (V2 si GitHub joint le serveur en SSH, V3) / D les deux (V2, V3). V3 : hébergeur du site (Vercel / Netlify / aucun). Choix rappelé et confirmé à la livraison (S10), modifiable | [V1 : B ; V2 : B ; V3 : D, Vercel] |
| D6 | Données personnelles et conformité (obligatoire : RGPD, accessibilité) : personnes concernées (aucune / collaborateurs / externes), données traitées, finalité, base légale, données sensibles (santé, opinions… à éviter), conservation du journal et des comptes désactivés (mois), responsable du traitement, DPO, référent accessibilité. Écrit dans `src/conformite.json` ; documents générés dans `docs/conformite/` | [collaborateurs ; identité professionnelle, compte, absences, journal ; finalité = objectif B1 ; intérêt légitime ; pas de données sensibles ; journal 24 mois ; comptes 12 mois ; contacts à confirmer] |
| D3 | Autre chose que l'agent doit savoir (contraintes, vocabulaire métier, interdits) | |
