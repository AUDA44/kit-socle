---
name: tests-et-preuves
description: Méthode pour écrire des tests qui protègent vraiment dans ce dépôt (quoi tester et à quel niveau, données d'essai, cas limites, refus de droits, couverture et tests de mutation). À utiliser dans toute tâche qui ajoute ou modifie du code, par l'Expert, et par le Relecteur pour les axes G11 et G14 (erreurs silencieuses).
---

# Tests et preuves — un test doit pouvoir échouer

Un bon test échoue quand le code est faux, et seulement dans ce cas. La couverture dit ce qui a été exécuté, pas ce qui a été vérifié.

Avant de commencer : lire les leçons de ce skill dans `plan/LECONS.md` (section « tests-et-preuves »).

## 1. Le bon niveau

Quel contrôle lancer, et à quel moment : `docs/socle/TESTS.md`.

Tester au niveau le plus bas qui prouve le critère. Plus bas = plus rapide, plus précis, moins fragile.

| Ce qu'on prouve | Niveau | Outil, emplacement |
|---|---|---|
| Règle métier, calcul, statut | Fonction pure | Vitest, `src/modules/<m>/domain/*.test.ts` ; exemple chiffré de `docs/BUSINESS_RULES.md` repris tel quel |
| Écriture de données | Actions du module | Vitest, `data/*.test.ts` : version, journal, annulation |
| Écran : affichage, saisie, erreurs, droits visibles | Composant | `@testing-library/react` seul (`screen.getByRole`, `fireEvent` ; ni `user-event` ni `jest-dom`), `ui/*.test.tsx` ; requêtes par rôle et libellé, pas par classe CSS |
| Parcours complet, accessibilité, clavier, sobriété | Navigateur | Playwright, `tests/e2e/` ; `npm run e2e`, `npm run e2e:lot` |
| Droits côté serveur (V2) | API | `server/*.test.ts` : un rôle autorisé, un rôle refusé, un compte désactivé |
| Droits côté base (V3) | SQL | Cas ajoutés à `supabase/tests/01_politiques.sql` (seul fichier lancé avec `00_auth_simule.sql`), `npm run supabase:tester` |

Un droit se teste sur **chaque couche** où il est appliqué (`docs/socle/STOCKAGE_SECURITE.md`) : l'écran qui masque un bouton ne prouve rien pour le serveur.

**Environnement et durée (v24.2, leçons du terrain)**

| Cas | Règle |
|---|---|
| Fichier `.test.ts` (règle, données, outil) | Tourne sous node, sans navigateur simulé : plus rapide. S'il touche au DOM (`document`, `window`, `localStorage`…), il déclare `// @vitest-environment jsdom` en première ligne. Message « document is not defined » ou « window is not defined » : `npm run tests:environnement` repère et annote |
| Fichier `.test.tsx` (écran) | Tourne sous jsdom, sans annotation |
| Tests lancés **en parallèle** (v24.7) | Un test ne dépend ni de l'ordre, ni d'un fichier écrit par un autre test, ni d'un port ou d'un nom fixe. Rouge seulement en parallèle : corriger le test, ne pas garder `KIT_COEURS=1` |
| Test qui mesure une **durée** (performance, temps réel) | Dans le navigateur : projet `perf`, à la demande (`npm run perf`). Pour un calcul : son propre fichier `<sujet>.performance.test.ts`, lancé seul après les autres (v24.8, `docs/socle/TESTS.md`). Jamais au milieu d'autres tests |
| Test de **volume** ou de **concurrence** qui vérifie un **résultat** (aucune perte, aucune corruption, ordre respecté) | Reste dans les tests lancés à chaque contrôle, même s'il prend quelques secondes, à condition d'être déterministe : horloge simulée, ordre des opérations fixé, aucune attente réelle |

## 2. Données d'essai

- Toujours fictives : noms inventés, montants ronds, dates fixes. Jamais de donnée réelle, même anonymisée.
- Date du jour : injectée (paramètre `aujourdhui`, horloge simulée), jamais lue du système.
- Créer une fabrique par module (`fabriquer<Objet>()`, par exemple dans `data/fabriques.ts`) qui donne un objet valide ; chaque test ne change que ce qu'il vérifie.

## 3. Ce que chaque fonctionnalité doit couvrir

1. Le cas nominal, avec la valeur attendue écrite en clair (pas recalculée par le code testé).
2. Les cas limites : vide, zéro, négatif, maximum, date en bord de période, texte très long, caractères accentués.
3. Les refus : saisie invalide (message attendu), droit absent (action refusée, rien n'est écrit).
4. Les états : chargement, liste vide, erreur, lecture seule, conflit de version si la donnée est partagée.

## 4. Vérifier que les tests vérifient

- Couverture du domaine ≥ 90 % (`npm run couverture`) : nécessaire, pas suffisant.
- Tests de mutation sur un module sensible (règles de calcul) : `npx stryker run --mutate "src/modules/<m>/domain/**/*.ts"` (`npm run mutation` fait muter tout `domain/`). Un mutant qui survit = un test qui ne vérifie pas ce qu'il croit. Seuils dans `stryker.config.mjs`.
- Test rapide de bon sens : casser volontairement une ligne du code testé ; au moins un test doit rougir. Remettre la ligne.

## 5. À refuser (Relecteur, axe G11)

| Constat | Pourquoi |
|---|---|
| Test sans assertion, ou qui vérifie seulement « ne plante pas » | Ne peut pas échouer |
| Valeur attendue calculée par la fonction testée | Tautologie |
| `skip`, `only`, test supprimé ou affaibli pour passer au vert | Masque une panne |
| Capture de référence mise à jour sans raison écrite dans `docs/DECISIONS.md` | Valide une régression |
| Capture de référence Linux (`*-linux.png`) créée sur un poste ou dans une session cloud | Un autre Chrome change les pixels : la CI tombe. Les références Linux viennent de l'artefact « qualite » de la CI (leçon remontée, v24.1) |
| Test qui fige un détail d'affichage (classe CSS, texte décoratif) | Casse sans bug, rate les vrais bugs |
| Délai arbitraire (`waitForTimeout`) | Test instable, surtout en parallèle ; attendre un état visible ou stable (exemple : `attendreRenduStable`, `tests/e2e/lot/app.ts`) |

## 6. Erreurs silencieuses (Relecteur, axe G14)

Une erreur qu'on ne voit pas est pire qu'une erreur qui plante : l'utilisateur croit que c'est enregistré.

| À refuser | À la place |
|---|---|
| `catch {}` ou `catch (e) { console.error(e) }` sans suite | Remonter l'erreur à l'appelant, ou l'afficher (état d'erreur de l'écran, `Toast` de ton « erreur ») |
| Échec transformé en valeur par défaut (`?? 0`, `\|\| []`, `return null`) sur une lecture ou une écriture | Distinguer « vide » de « en échec » dans le type retourné (`{ ok: false, erreur }`) |
| Promesse lancée sans `await` ni `.catch` | `await`, ou `void promesse.catch(signaler)` quand l'attente n'est pas voulue |
| `safeParse` dont l'échec est ignoré | Refuser la donnée et dire pourquoi (import, formulaire) |

Preuve attendue pour chaque correction : un test qui simule l'échec (dépôt qui rejette, fichier illisible) et vérifie que l'utilisateur le voit.

## 7. Échec de la CI : comprendre avant de renvoyer (minutes comptées, v24.5)

Un passage complet de la CI coûte environ 30 minutes du forfait GitHub de l'utilisateur, et un échec dans `check:lot` en coûte près de 20. Renvoyer « pour voir » ne corrige rien et vide le forfait.

0. D'abord `npm run ci:etat` (v24.6) : « non exécuté » (GitHub Actions désactivé ou restreint, démarrage refusé, forfait épuisé) n'est pas un échec. Ne rien corriger dans le code, le dire à l'utilisateur une fois ; la référence est alors le contrôle local `npm run check:lot`, et les garde-fous se valident dans le chat ou au terminal.
1. Lire la cause : `gh run view <id> --log-failed` (l'étape en échec et ses dernières lignes), ou l'artefact « qualite » (`gh run download <id> -n qualite -D /tmp/qualite`).
2. Corriger, puis reproduire en local la partie qui échouait (`npm run check:tache`, le test e2e visé, `npm run garde-fous`).
3. Captures Linux en écart : ne jamais les produire dans la session. Reprendre celles de l'artefact de ce même passage, les committer avec la raison dans `docs/DECISIONS.md`, en une fois pour tous les écrans concernés.
4. Garde-fous stricts en échec (demandes en attente) : inutile de renvoyer tant que l'utilisateur n'a pas validé. Proposer la validation (résumé, phrase dans le chat ou GitHub), puis envoyer une seule fois.
5. Un seul nouvel envoi par correction. Deux échecs de suite sur la même cause : passer à l'agent `expert` (skill `diagnostic`) au lieu d'essayer encore.

## Compte rendu

Dans `plan/JOURNAL.md`, pour la tâche : tests ajoutés (fichier, ce qu'ils prouvent), cas limites couverts, et le résultat de la mutation si elle a été lancée.
