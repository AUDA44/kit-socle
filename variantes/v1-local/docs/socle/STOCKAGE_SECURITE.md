# Stockage, sécurité, sauvegardes

## Format des collections

```json
{ "collection": "contrats", "schema": 1, "version": 42, "updatedAt": "2026-10-19T21:10:00.000Z", "updatedBy": "d.dupont", "records": [ ... ] }
```

JSON indenté (2 espaces), lisible et éditable ; champs calculés jamais stockés ; dates `YYYY-MM-DD` ; `null` plutôt que chaîne vide ; schémas Zod en `passthrough` pour tolérer une édition manuelle ; migrations par numéro de `schema`. Un fichier illisible ou invalide n'est **jamais écrasé** : message avec la ligne fautive et proposition de restaurer la dernière copie valide.

## Accès au dossier

`showDirectoryPicker({ mode: 'readwrite' })` une fois par poste ; handle mémorisé en IndexedDB ; au lancement `queryPermission`, et si besoin bandeau « Cliquez pour autoriser l'accès au dossier ». Navigateur sans File System Access : message + mode démo. Dossier vide : assistant d'initialisation (espace, premier administrateur).

## Comptes et droits

- `_admin/users.json` : login, personne liée, actif, hash/sel/itérations (PBKDF2-SHA256, 600 000, sel 16 o), `doitChangerMotDePasse`, rôles par espace (`'*'` = tous), dernière connexion.
- Rôles par défaut : administrateur, responsable, contributeur, lecteur (renommés / complétés au cadrage). Droits déclarés par chaque module (`droits` de sa définition) et fusionnés en une matrice.
- Session en `sessionStorage` (ou 8 h si « Rester connecté ») ; compte relu au démarrage ; 5 échecs → attente 30 s ; réinitialisation par mot de passe temporaire.
- **Sans serveur, les rôles ne s'appliquent que dans l'interface.** La protection réelle vient des droits NTFS du dossier partagé (groupe par espace, `_admin` en écriture pour les administrateurs). L'aide utilisateur le dit.

## Concurrence

Verrou par fichier `_locks/<collection>.lock` (`createIfAbsent`, 30 s, renouvelé toutes les 10 s) ; contrôle de version et rejeu ; verrou occupé → attente 5 s puis message nominatif + « Forcer le déverrouillage » (journalisé). Forcer est sans risque : l'autre écriture échouera au contrôle de version et sera rejouée.

## Sauvegardes (3 niveaux automatiques)

| Niveau | Quoi | Quand | Rétention |
|---|---|---|---|
| 1 · Copie avant écriture | le fichier tel qu'avant | chaque écriture | 50 par collection |
| 2 · Instantané complet | zip (fflate) de l'espace + manifeste (sha256, nombre d'objets) | 1re ouverture de la journée (fichier `.jour-AAAA-MM-JJ` en `createIfAbsent`), avant import / opération de masse / restauration, et à la demande | 14 quotidiens, 8 hebdomadaires, 12 mensuels |
| 3 · Journal | chaque modification, avant / après | continu | illimité, un fichier par mois |

Copie secondaire des instantanés vers un second dossier : option, désactivée par défaut.

## Restauration (Administration › Données)

Espace entier à la date d'un instantané, une collection, ou un objet à une date (instantané antérieur + rejeu du journal). « Comparer » avant de restaurer ; instantané `avant-restauration` systématique ; action journalisée.
