# Mise à jour vers la v24.2 — téléphone, tablette et tests plus rapides

La v24.2 répond à deux retours du terrain. Le premier : l'affichage sur téléphone et tablette, que le test mobile de la v24.1 trouvait en défaut sur une vraie application. Le second : la durée des tests, mesurée sur une application de près de 5 000 tests.

## Téléphone et tablette

| Changement | Effet |
|---|---|
| **Seuil unique** `SEUIL_BUREAU_PX` (1024 px) dans `src/core/app/seuils.ts`. Tailwind en tire l'écran `bureau:` (`@media screen(bureau)` dans `socle.css`) et la coquille le lit avec `useEcranLarge()` | Une seule valeur à changer, jamais deux seuils qui divergent |
| **Sous 1024 px** (téléphone, tablette en portrait, tablette en paysage de moins de 1024 px) : barre d'en-tête fixe avec le bouton « Menu », le logo, le nom et les actions des modules (cloche), cibles de 44 px. Le menu complet (sections repliables, compteurs, projet, profil, thème, mot de passe, déconnexion) s'ouvre dans un tiroir à gauche, par-dessus la page, sur un fond assombri : tout l'écran sur téléphone, 320 px sur tablette | Le contenu commence en haut de l'écran ; plus de menu déplié à faire défiler avant la page |
| **Tiroir accessible** : fenêtre modale liée au bouton (`aria-expanded`, `aria-controls`). Il se ferme par Échap, par un clic sur le fond ou après le choix d'une page. Le focus reste dans le tiroir, puis revient au bouton. La page est bloquée dessous. Pas d'animation en mouvement réduit | Motif « fenêtre modale » de WAI-ARIA ; cibles de 44 px |
| **À partir de 1024 px** (bureau, et tablette en paysage de 1024 px ou plus) : rien ne change (menu latéral, mode réduit) | Rendu bureau identique : captures bureau d'une application V1 neuve comparées à celles de la v24.1, aucune différence |
| La barre de navigation basse du thème Noël, jamais affichée, est retirée | Code mort en moins |
| `KpiCard` : libellé qui passe à la ligne ; valeur insécable (« 300 000 € » ne se coupe plus), à 32 px tant qu'elle tient dans la carte, plus petite (16 px au moins) seulement si sa longueur l'exige ; tendance et détail qui passent à la ligne. Nouvelle option `libelleSerie` (description de la mini-courbe) | Plus de libellé qui sort de la carte |
| **Grilles** : toute grille du socle, du générateur de modules (`--maquette`) et du module optionnel Qualité commence par une colonne qui peut rétrécir (`grid-cols-[minmax(0,1fr)] md:grid-cols-N`) ; les colonnes de largeur minimale sont bornées à l'écran (`minmax(min(300px,100%),1fr)`) ; les listes de définitions utilisent `[auto_minmax(0,1fr)]` | Plus de page de 337 px pour 320 px (liste du module Qualité) |
| `Table` : colonne `souple` (part de la place libre) avec `TexteSouple` (largeur minimale, points de suspension), option `serree` (espacement de 8 px) — leçon d'une application, reprise dans le socle | Listes denses sans débordement à 1440 px, menu ouvert |
| Route `actifSous` : un écran sans entrée de menu garde l'entrée de son choix surlignée (leçon d'une application) | |
| Raccourci « Ctrl K » masqué sur écran tactile ; panneau des notifications gardé dans l'écran quand la cloche est à droite ; en-tête de page : sur une zone étroite (tablette), les actions passent à la ligne au lieu d'écraser le titre (« Opportuni… ») | |

**Tests**

- `tests/e2e/lot/mobile.lot.spec.ts` contrôle maintenant **320, 768 et 1024 px** (1024 px : menu latéral, le plus petit bureau). Il mesure aussi le tiroir ouvert et l'écran de connexion. Un texte dans une boîte qui masque (`overflow: hidden`) sans points de suspension est désormais contrôlé, et une zone de page (contenu, tiroir) qui défile en largeur compte comme une page qui défile : avant, à partir de 1024 px, la coquille masquait tout et le contrôle ne voyait rien. À 320 et 768 px, il vérifie le tiroir : bouton de 44 px, ouverture, focus piégé, choix d'une page, Échap, clic sur le fond, retour du focus.
- Le test unitaire `Shell.test.tsx` couvre la coquille sous le seuil.
- Captures de référence téléphone (390 px) et tablette (768 px), menu fermé et menu ouvert, dans `captures.lot.spec.ts`.
- Le rapport qualité affiche un contrôle « Téléphone et tablette » (domaine Accessibilité), lu dans `reports/mobile.json` (RGAA 10.11, WCAG 1.4.10 et 2.5.8). Ce rapport est maintenant organisé par format : `{ formats: { telephone, "tablette-portrait", "tablette-paysage" } }`.

## Tests plus rapides

| Changement | Gain mesuré |
|---|---|
| **Environnement par type de fichier** (`vite.config.ts`, projets Vitest « logique » et « ecrans »). Les `.test.ts` et `.test.mjs` tournent sous node. Les `.test.tsx` tournent sous le navigateur simulé (jsdom). Un `.test.ts` qui touche au DOM déclare `// @vitest-environment jsdom` en première ligne | Projet V1 neuf : 105 s → 86 s. Application de terrain (4 939 tests, 2 cœurs) : 379 s → 368 s ; la préparation du navigateur simulé passe de 47 s à 21 s, le reste du temps est pris par les imports. Nombre de tests et couverture identiques |
| `npm run tests:environnement` lance les `.test.ts` sous node et annote ceux qui échouent faute d'API du navigateur (« document is not defined »). `-- --affiner` retire les annotations posées par prudence à la mise à jour quand le fichier passe sous node | Repérage automatique, précis |
| **Sobriété en une ouverture** : `sobriete.lot.spec.ts` ouvre l'application une fois, puis passe d'un écran à l'autre par ancre, avec le cache du navigateur coupé. Les requêtes et le poids de chaque écran s'ajoutent à ceux de l'ouverture. Avant, l'application de plusieurs Mo était rechargée pour chaque écran. Une page témoin prouve que les dépassements restent détectés | Mêmes chiffres par écran (DOM, requêtes, poids) sur une application V1 neuve (14 écrans, 20 s → 11 s) et sur une application de terrain (36 écrans, 60 s → 25 s). Limite : une image mise en cache mémoire par un écran précédent n'est pas recomptée, et une notification laissée ouverte compte dans le DOM de l'écran suivant |
| `tools/verifier-types.test.mjs` : les trois tests qui lancent le vrai compilateur ne tournent que dans le dépôt du kit (ou avec `KIT_TESTS_OUTILS=1`). Dans une application, l'outil est protégé par les garde-fous | ≈ 20 s de moins par contrôle complet (3 tests notés « sautés ») |
| **Règle** (skill `tests-et-preuves` § 1) : un test qui mesure une durée va dans le projet `perf` (à la demande). Un test de volume ou de concurrence qui vérifie un résultat (aucune perte, aucune corruption), rendu déterministe (horloge simulée), reste dans les tests de chaque contrôle | |

Inchangé, et voulu : `check:tache` (contrôle rapide ou complet selon le risque), couverture mesurée en un passage, annulation des contrôles CI obsolètes, performance et mutation à la demande, tests d'écran unitaires et e2e (seul l'e2e teste le vrai fichier HTML).

## À faire à la mise à jour (v24.2)

1. Valider les garde-fous comme d'habitude (configuration Vitest et Tailwind, tests de fin de lot, socle).
2. La mise à jour ajoute `// @vitest-environment jsdom` aux fichiers `.test.ts` propres à l'application qui pourraient toucher au DOM. Le repérage est prudent : il ne lance rien. Pour gagner le temps prévu, lancer `npm run tests:environnement -- --affiner` (environ 1 min) : les fichiers qui passent sous node perdent l'annotation, ceux qui échouent la gardent. Lancer ensuite `npm run tests:environnement` : il annote ce que le repérage prudent ne peut pas voir, par exemple un test du kit retouché par l'application, ou un `src/testSetup.ts` adapté qui touche à `window`. Committer.
3. Si l'application a gardé son propre `vite.config.ts` (conflit réglé avec `--garder`), y reprendre le bloc `projects` du kit.
4. Lancer `npm run check:lot`. Le test mobile contrôle maintenant aussi 768 et 1024 px, ainsi que l'écran de connexion. Un échec nomme l'écran, la largeur et le texte en cause. Le plus souvent, il s'agit d'une grille sans colonne par défaut dans un module de l'application : `grid-cols-3` ou `grid md:grid-cols-3` → `grid-cols-[minmax(0,1fr)] md:grid-cols-3`. Un tableau large doit défiler dans son conteneur (`Table`). La correction est une tâche de l'application.
5. Captures de référence : ajouter les nouvelles captures téléphone et tablette. Les références Linux viennent de l'artefact « qualite » de la CI : le premier passage de la CI échoue exprès, en le disant. Celles du poste se créent avec `npm run captures:maj`. Les captures bureau ne changent pas, sauf sur un écran où une `KpiCard` est très étroite.
6. Un écran ou un test qui attendait `data-testid="menu-lateral"` sur un écran de moins de 1024 px doit attendre `entete-mobile` (barre d'en-tête) ou ouvrir le tiroir (`ouvrir-menu`, puis `menu-tiroir`).
