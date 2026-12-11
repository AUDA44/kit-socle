---
name: diagnostic
description: Méthode pour trouver et corriger une panne dans ce dépôt (test rouge, écran qui casse, contrôle qui échoue, comportement inattendu). À utiliser par l'Expert pour toute tâche confiée (dont les tâches en échec répété), et par le Constructeur dès un premier échec qu'il ne s'explique pas, avant de réessayer.
---

# Diagnostic — prouver la cause avant de corriger

Une panne se corrige une fois, à sa cause, avec un test qui la prouve. Corriger au hasard jusqu'au vert déplace le problème : c'est la première chose que la relecture (G11) cherche.

Avant de commencer : lire les leçons de ce skill dans `plan/LECONS.md` (section « diagnostic »). Une panne déjà vue y a peut-être sa règle.

## 1. Reproduire

- Noter dans `plan/JOURNAL.md` la commande exacte qui échoue (`npm run …`, nom du test) ou le parcours à l'écran (`#/route`, rôle, données de démonstration), et le message d'erreur tel quel.
- Relancer une fois. Si la panne ne revient pas : test instable. Chercher une attente manquante, une date « aujourd'hui », un ordre de tri non fixé, un état partagé entre tests ; jamais d'augmentation de délai sans cause.

## 2. Isoler

Réduire au plus petit cas qui échoue, puis situer la couche. Une seule hypothèse à la fois, vérifiée par une commande ou un test.

| Couche | Indices | Où regarder |
|---|---|---|
| Règle métier | Mauvais calcul, mauvais statut | `src/modules/<m>/domain/`, exemple chiffré de `docs/BUSINESS_RULES.md` |
| Données | Fichier refusé, champ vide, erreur Zod | Schéma Zod du module, enveloppe `schema`, skill `evolution-donnees` |
| Droits | Bouton absent, 403, erreur `42501` | Droits du module, `src/core/auth/permissions.ts`, `server/droits.ts` (V2), `supabase/migrations/` (V3) |
| Stockage | Conflit de version, verrou, copie | `src/core/storage/`, journal du dépôt |
| Écran | Rendu, focus, clavier | Composant, test Testing Library, capture `e2e:lot` |
| Outils | Contrôle rouge sans changement de code | Garde-fous, version de Node ou de npm, navigateur de test |

Comparer avec ce qui marchait : `git log -p` et `git diff` sur les fichiers en cause. Pas de `git stash` : il est partagé entre les espaces de travail de la construction parallèle.

## 3. Prouver

Écrire d'abord le test qui échoue **pour la bonne raison** (le message dit la panne, pas une erreur d'import). Le placer au niveau le plus bas qui la montre : fonction pure de `domain` plutôt qu'écran, écran plutôt que parcours complet. Méthode : skill `tests-et-preuves`.

Exception : panne d'outillage (installation, version) sans code applicatif en cause. La preuve est alors la commande qui échoue puis passe, notée au journal.

## 4. Corriger

- Corriger la cause, dans la couche trouvée. Ne pas affaiblir un contrôle : pas de `skip`, de seuil abaissé, de règle désactivée, de `any`, de capture mise à jour sans raison. Si un contrôle semble faux : `plan/BLOCKERS.md`, et une demande dans `plan/GARDE-FOUS.md` s'il est protégé.
- Le test du § 3 passe au vert, puis `npm run check:tache`.

## 5. Élargir

- Chercher les cas voisins de la même cause (même fonction ailleurs, même droit dans une autre variante, même champ dans un autre module) et les couvrir.
- Si la panne venait d'un piège qu'une règle aurait évité : une ligne dans `plan/LECONS.md` (section du skill concerné, format en tête du fichier).

## Pièges connus du kit

| Symptôme | Cause habituelle |
|---|---|
| `npm run check` rouge dès le début, sans code modifié | Garde-fous changés non validés : `npm run garde-fous`, puis validation par un humain |
| Tests navigateur : « Executable doesn't exist » | Navigateur de test d'une autre version : `npx playwright install chromium` |
| npm 10 : « Cannot read properties of null (reading 'edgesOut') » | Bloc `overrides` de `package.json` perdu ou modifié lors d'un arbitrage : reprendre celui du kit |
| Action visible mais refusée au serveur (V2) ou à la base (V3) | Droit déclaré à l'écran sans règle serveur ou SQL : l'écran et la couche serveur (V2) ou SQL (V3) doivent dire la même chose |
| Fichier refusé « version plus récente » | Un poste a déjà la nouvelle version de l'application : mettre à jour le fichier `.html` partout (V1) |

## Compte rendu

Dans `plan/JOURNAL.md` : symptôme, cause prouvée (fichier et ligne), test ajouté, cas voisins vérifiés. Si la cause n'est pas trouvée : ce qui a été écarté et comment, puis `plan/BLOCKERS.md`.
