# Choisir la variante d'hébergement

Trois variantes prêtes et vérifiées. Les modules fonctionnels sont identiques dans les trois ; seuls changent le stockage, la connexion, les sauvegardes et la livraison. On peut **commencer en V1 et passer plus tard en V2 ou V3** : le socle précodé est le même dans les trois variantes, seul l'accès aux données change. Passage de V1 à V2 : `npm run serveur:importer -- <dossier V1>` reprend le dossier partagé tel quel.

## Comparatif

| | **V1 · Local** | **V2 · Serveur interne** | **V3 · Cloud Supabase** |
|---|---|---|---|
| Ce qu'on installe | Rien : un fichier HTML dans un dossier partagé | Node.js sur une machine du réseau (serveur ou poste allumé en permanence) | Rien en interne : projet Supabase + hébergement statique |
| Base de données | Fichiers JSON lisibles | SQLite (un fichier `.db` sur le serveur) | PostgreSQL géré |
| Utilisateurs qui écrivent en même temps | ≤ 15 | ≤ 200 | Plusieurs milliers |
| Volume | ≤ 20 000 objets par collection | Centaines de milliers | Millions |
| Socle | **Précodé et testé** (repris de Pilote) : S01 à S09 deviennent des vérifications | **Précodé et testé**, branché sur le serveur | **Précodé et testé**, branché sur Supabase (collections rangées objet par objet) |
| Connexion | Comptes locaux | Comptes vérifiés par le serveur ; SSO Microsoft (Entra ID) à ajouter si demandé | Supabase Auth (e-mail + mot de passe) ; SSO Microsoft à ajouter si demandé |
| Droits | Appliqués dans l'interface ; protection réelle = droits NTFS du dossier | Vérifiés par le serveur | Vérifiés par la base (Row Level Security) |
| Temps réel | Relecture toutes les 15 s | Relecture toutes les 15 s (notifications serveur possibles) | Relecture toutes les 15 s (temps réel Supabase possible) |
| E-mails, tâches planifiées | Non | Oui (tâches du serveur) | Oui (Edge Functions, cron) |
| Accès mobile / extérieur | Non | Selon le réseau (VPN) | Oui |
| Sauvegardes | Automatiques dans le dossier (copies, instantanés, journal) | Copie quotidienne de la base + journal, restauration depuis l'administration | Sauvegardes Supabase (selon l'offre) + journal par objet en base + copies et instantanés du socle |
| Déploiement à la demande (D5) | `npm run deployer` : copie dans le dossier partagé, 10 versions gardées | `npm run deployer` (SSH ou partage + script du serveur) et/ou bouton GitHub ; 5 versions gardées, retour arrière | `npm run deployer` et/ou bouton GitHub : migrations Supabase puis site (Vercel, Netlify) ; retour du site |
| Données hors de l'entreprise | Non | Non | Oui (choisir une région UE ; à valider avec la DSI / RGPD) |
| Coût | 0 | Une machine à maintenir | Offre gratuite limitée, puis abonnement |
| Intervention DSI | Aucune (droits du dossier conseillés) | Machine, port réseau, éventuellement SSO | Validation de l'hébergement externe, SSO |

## Règle de recommandation (appliquée par l'agent après le bloc A du tour 1)

1. Données interdites hors de l'entreprise, **ou** aucune infrastructure possible → **V1**, si les autres critères le permettent, sinon **V2**.
2. Accès mobile ou extérieur, e-mails automatiques, plus de 15 personnes qui saisissent en même temps, droits fins opposables → **V2** (si les données doivent rester en interne et qu'une machine est disponible) ou **V3**.
3. Pas de serveur interne disponible et données autorisées dans un cloud européen → **V3**.
4. En cas d'hésitation : **V1** pour démarrer vite, en sachant que le passage en V2 ou V3 est prévu par l'architecture.

L'agent présente la recommandation avec ses raisons et les deux autres options ; le choix est noté dans `docs/DECISIONS.md` (D01) et appliqué par `node tools/appliquer-variante.mjs <v1|v2|v3>`.

## Ce qui reste impossible même en V3

Fonctionnement hors ligne complet avec synchronisation de conflits complexes, calculs lourds (plusieurs minutes) dans le navigateur, intégration à un logiciel interne sans API. Ces besoins sont signalés au cadrage et sortis du périmètre ou traités par une solution dédiée.
