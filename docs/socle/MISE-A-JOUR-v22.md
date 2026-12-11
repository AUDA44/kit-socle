# Passer une application au Kit Socle v22

> Note de mise à jour (procédure générale : `docs/socle/MISE-A-JOUR-KIT.md`, commande `/mettre-a-jour-kit`). Mise à jour garantie depuis la v12.2.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| Outils de développement sans faille connue | Vite 7.3.8, Vitest et couverture 4.1.12, Playwright 1.65.2, Stryker 10.1.1, plugin React 5.2.0, vite-plugin-singlefile 2.3.4, @types/node 22.20.7. `npm audit` ne signale plus aucune faille critique ni haute (il restait 3 critiques et 4 hautes, toutes dans les outils) |
| Configuration | `vite.config.ts` : référence `vitest/config` (exigée par Vitest 4). `package.json` : `"overrides": { "vitest": "4.1.12" }`, sans quoi npm 10 échoue (« Cannot read properties of null (reading 'edgesOut') ») en résolvant les dépendances du lanceur de Stryker |
| Migration v19 | Reconnaît le fichier `src/parametres.ts` du kit qui porte le rôle « qualite » : une application d'avant la v19 récupère bien ses propres rôles et sections (défaut présent dans les zips v21 et v21.1) |

## Points d'attention

- **Navigateur de test** : Playwright 1.65 utilise un Chromium plus récent. Lancer `npx playwright install chromium` après `npm install` (le démarrage le fait seul).
- **Dépendances propres à l'application** : si l'application a ajouté des paquets, `package.json` et `package-lock.json` peuvent être en conflit. Garder les versions du kit pour les outils ci-dessus, puis `npm install`.
- **npm** : le verrou de la v21 a été repris et seuls les outils ont changé (les autres dépendances indirectes restent identiques) ; `npm ci` et `npm install` fonctionnent avec le npm 10 livré avec Node 20 et 22.
- **Failles modérées restantes** (14) : outils de lint, de mutation et dépendances d'Excel (`exceljs` via `uuid`, `fflate`) ; aucune correction disponible sans changer de version majeure. Elles restent signalées par le rapport qualité.

## v22.1 — Sécurité : OWASP ASVS niveau 1

L'onglet « Validation et score » du module Qualité gagne une famille « Sécurité (ASVS) » : les 70 exigences du niveau 1 de l'OWASP ASVS 5.0.0, avec leur numéro officiel et un résumé en français.

- Elles comptent dans le domaine Sécurité, comme les autres critères manuels. Aucune n'est validée d'office par un test : chacune demande une réponse (oui, non, non applicable) avec sa preuve.
- Une application qui n'a pas encore répondu voit donc son score Sécurité baisser. C'est voulu : avant, ce domaine ne reposait que sur les contrôles automatiques.
- Validité d'une réponse : 12 mois.
- Les intitulés sont des résumés. Le texte qui fait foi est celui de l'OWASP (https://github.com/OWASP/ASVS/tree/master/5.0), sous licence CC BY-SA 4.0.
- L'export vers Vigie ignore ces exigences pour l'instant : Vigie ne connaît pas encore leurs identifiants.

Rien à faire à la mise à jour : la famille apparaît dès que le module Qualité est installé.

## v22.2 — Le rôle Qualité ne lit plus les données des projets

Un compte au rôle Qualité valide les critères qualité, sans avoir besoin des données métier. Il ne les voit donc plus.

- **V2 (serveur)** : lecture, test d'existence et liste d'un dossier `projets/<CODE>/` refusés quand le rôle sur ce projet est `qualite`. La liste du dossier `projets` ne montre que les projets que le compte peut lire.
- **V3 (Supabase)** : nouvelle migration `0005_qualite_lecture.sql`, même règle dans `peut_lire`, donc pour toutes les lectures et toutes les politiques de sécurité. À appliquer avec `npm run supabase:migrer` après la mise à jour.
- **Application** : à la connexion, un compte Qualité ne charge que les fichiers communs et arrive directement sur l'écran Qualité. Les autres écrans lui sont fermés.
- **V1 (dossier partagé)** : sans serveur, seule l'interface applique la règle. Quelqu'un qui ouvre le dossier partagé voit toujours les fichiers.
- Un rôle propre à un projet l'emporte sur le rôle global, comme partout : un compte `{"*": "qualite", "ALPHA": "contributeur"}` travaille normalement sur ALPHA.
- Au passage, le rôle d'un compte se lit uniquement sur ses propres clés : un projet nommé « constructor » ou « toString » ne donne plus un faux rôle.

À faire à la mise à jour : en V3, appliquer la migration 0005. Rien d'autre.

## v22.3 — Mise à jour plus automatique

`npm run kit:mettre-a-jour -- --appliquer` fait maintenant lui-même ce qu'il fallait penser à faire après :

| Étape | Avant | Depuis la v22.3 |
|---|---|---|
| Où poser le zip | `.kit/arrivee/` seulement | Aussi à la racine (un seul `kit-socle-application-vXX.zip`), rangé dans `.kit/` ensuite |
| `npm install` | Affiché | Lancé si les dépendances ont changé |
| Navigateur de test | À y penser | `npx playwright install chromium` lancé si la version de Playwright change |
| Migrations V3 | À y penser | Listées en fin de mise à jour ; appliquées avec `--migrer` seulement (elles touchent la vraie base) |

S'il reste des conflits à arbitrer, les installations attendent : l'outil le dit, et `npm install` se relance après l'arbitrage. `--sans-installer` désactive ces étapes.

Restent à vous, volontairement : valider les garde-fous (`npm run garde-fous:valider "…"`), puis `npm run check:lot`, qui exige cette validation, et le commit.

**Sécurité (v22.3)** : une faille haute a été publiée après la v22.2 sur `unzipper` (« Zip Slip », lecture de zips piégés), une dépendance d'`exceljs`. Le kit force la version corrigée 0.12.5 (`"overrides"` de `package.json`) et passe `fflate` en 0.8.4 (faille modérée corrigée). `npm audit` ne signale de nouveau aucune faille critique ni haute ; 6 failles modérées restent, sans correctif qui ne casse pas `exceljs`. Si l'application a son propre bloc `"overrides"`, gardez la ligne `"unzipper": "0.12.5"` en arbitrant `package.json`.
