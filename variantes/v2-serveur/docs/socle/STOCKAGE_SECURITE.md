# Stockage, sécurité, sauvegardes — V2 · Serveur interne

## Principe

Le socle précodé range ses données comme dans un dossier partagé (fichiers JSON des collections, verrous, copies avant écriture, journal). En V2, ces fichiers sont gardés **par le serveur, dans SQLite**, et le serveur **vérifie le mot de passe et les droits à chaque requête**. Le navigateur n'accède jamais directement à la base.

## Composants

| Élément | Choix |
|---|---|
| Serveur | Node.js 20+, Fastify 5, exécuté par `tsx` ; sert l'application (`dist/`) et l'API `/api` (`server/app.ts`) |
| Base | SQLite (`better-sqlite3`, mode WAL) : `donnees/application.db` ; tables `fichiers` (chemin, contenu, date) et `sessions` |
| Client | `HttpAdapter` et `SessionServeur` (`src/core/storage/httpAdapter.ts`) ; démarrage dans `src/core/app/demarrage/acces.ts` |
| Droits | `server/droits.ts` (rôles lus dans `_admin/users.json`) |

## API

| Route | Rôle |
|---|---|
| `GET /api/sante` | État du serveur (installation en cours ou non) |
| `POST /api/session` · `DELETE` · `GET` | Connexion (mot de passe vérifié par le serveur), déconnexion, état |
| `POST /api/session/installation` | Jeton provisoire du poste qui installe, tant qu'aucun compte n'existe |
| `GET / PUT / DELETE /api/fichiers?chemin=` | Lire, écrire, supprimer un fichier (ou un dossier) |
| `POST /api/fichiers/creer-si-absent` | Création atomique (verrous du socle) |
| `GET /api/dossiers?chemin=` · `GET /api/existe?chemin=` | Liste d'un dossier, existence |

## Droits vérifiés par le serveur

| Situation | Règle |
|---|---|
| Installation (aucun compte) | Tout est permis au poste qui installe ; son jeton devient la session du premier administrateur dès qu'il crée les comptes |
| Sans session | `_admin/users.json` est remplacé par une fiche fictive inactive et `projets.json` par une liste vide : ni comptes ni projets exposés |
| Administrateur | Tout |
| Autre compte | Lecture des fichiers communs et des seuls projets `projets/<CODE>/` où il a un rôle autre que `qualite` (rôle global « * » : tous ; un rôle propre au projet l'emporte), le rôle Qualité ne voyant que les fichiers communs, jamais des copies du fichier des comptes ; écriture dans `projets/<CODE>/` si son rôle sur le projet n'est ni `lecteur` ni `qualite` ; dans `_qualite/` (validations du module Qualité, v21), seulement avec le rôle global `qualite` ; dans `_admin/users.json`, uniquement sa propre fiche, jamais ses rôles ni son statut (toute autre différence est refusée : la gestion des comptes et des projets est réservée à un administrateur de tous les projets) ; journal du socle en ajout seul, à son propre nom ; copies du fichier des comptes : création seulement |
| Empreintes | Celles des autres comptes ne sont jamais envoyées ; jamais écrites dans le journal (socle) et retirées du journal des comptes par le serveur, y compris à la reprise d'un dossier V1 ; les copies avant écriture reçoivent la vraie version, rangée par le serveur ; connexion d'un identifiant inconnu au même coût de calcul |
| Compte désactivé | Sa session ne vaut plus rien à la requête suivante |

## Mesures de sécurité

| Mesure | Détail |
|---|---|
| Sessions | Jeton aléatoire de 256 bits, 12 h, gardé dans le navigateur et envoyé en `Authorization: Bearer` |
| Tentatives de connexion | 5 échecs pour un identifiant depuis une adresse → 30 s d'attente (429 + `Retry-After`) |
| En-têtes | `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Cache-Control: no-store` |
| Politique du fichier livré | `connect-src 'self'` : l'application ne parle qu'à son serveur |
| Chemins | Refus des `..` et caractères interdits ; « fichier à la place d'un dossier » signalé (409) |

Non fournis (à ajouter seulement si le cadrage le demande) : SSO Microsoft Entra ID, limite de débit globale de l'API, HTTPS direct (conseillé : proxy ou certificat interne).

## Sauvegardes

| Niveau | Où |
|---|---|
| Copies avant écriture, journal, instantanés du socle | Dans la base (comme dans un dossier partagé) ; restauration depuis Administration › Données |
| Copie à chaud de la base | Au démarrage puis chaque jour dans `donnees/sauvegardes/` ; les `SAUVEGARDES_CONSERVEES` (14) plus récentes sont gardées |
| Dossier `donnees/` | À inclure dans la sauvegarde de la machine |

## Reprise d'une application V1

`npm run serveur:importer -- <dossier partagé V1>` copie tous les fichiers du dossier dans la base (serveur arrêté). Les comptes, empreintes et rôles sont repris tels quels.

## Déploiement

Machine Windows ou Linux du réseau : `npm ci`, `npm run build`, puis `npm run serveur`, installé comme service (tâche S10). Réglages par variables d'environnement du service (`PORT`, `HOTE`, `DOSSIER_DONNEES`, `SAUVEGARDES_CONSERVEES` ; voir `deploiement/application.service` ou NSSM sous Windows) : le fichier `.env` n'est pas lu par le serveur. HTTPS conseillé.

## Tests

`server/contrat.test.ts` (suite de conformité du stockage), `server/integration.test.ts` (socle de bout en bout : installation, comptes, droits), `server/app.test.ts` (routes, en-têtes, tentatives), `server/importer.test.ts`, `tests/e2e/serveur.spec.ts` (navigateur réel sur le vrai serveur).
