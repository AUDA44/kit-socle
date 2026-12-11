# Passer une application au Kit Socle v18

> Note de mise à jour (procédure générale : `docs/socle/MISE-A-JOUR-KIT.md`, commande `/mettre-a-jour-kit`). Mise à jour garantie depuis la v12.2.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| Cloner l'application | `npm run kit:cloner` et `/cloner-application` : la même application pour une autre équipe, ou une base pour une nouvelle (`docs/socle/CLONER-APPLICATION.md`) |
| Nouveaux composants (`@core/ui`) | `Gantt`, `GrilleCharge`, `FeuilleTemps`, `Onglets`, `ZoneTexte`, `Meteo`, `ListeAlertes`, formats `formaterEuros`, `formaterDate`, `formaterPourcent` ; montrés dans la vitrine (`#/vitrine`) |
| Saisie | `ChampDate` : saisie jj/mm/aaaa et calendrier (`ChampDateCompact` pour les filtres), toute date réelle acceptée (une date de naissance d'avant 2000 aussi ; une plage plus étroite se donne avec `min` et `max`) ; `ChampNombre` : virgule française et flèches. Ce sont des champs texte, plus des champs natifs |
| Panneau latéral | `Drawer` : focus sur le premier champ à l'ouverture (comme avant) ; `focusInitial="panneau"` pour une fiche en lecture, le panneau prend alors le focus avec un contour visible au clavier |
| Tableaux | `Table` : tri, pied de tableau, colonnes secondaires et tertiaires qui s'effacent quand la place manque, `limite`, `onOrdre` |
| Kanban | Déplacement au clavier par la barre d'espace, `cartesMax`, en-tête de colonne personnalisable |
| Menu | Sections pliables (mémorisées par compte sur le poste), menu qui défile quand il dépasse ; un seul projet : nom affiché sans liste |
| Modules | Nouveaux champs facultatifs : `accueil` (page d'accueil fournie par un module), `libelleCompte`, `visible` sur une entrée de menu ; la lecture publiée donne `roleCourant` |
| Recherche Ctrl+K | Seulement ce que le rôle peut ouvrir (droit de la route) |
| Date du jour | Sur un dossier réel, elle suit le changement de jour (poste ouvert plusieurs jours) et `?today=` est ignoré ; en démonstration, `DATE_DEMO` (`src/demo/amorcage.ts`) peut la figer |
| Store | `creer(fabrique)`, `modifier(id, (objet, enregistrements))`, `ecrireEnsemble` |
| Mesure de performance | L'écran `#/vitrine/performance` existe : `npm run perf` mesure enfin réellement |

## Points d'attention

- **Captures de référence** : l'en-tête de page, le menu et les tableaux changent un peu : `npm run captures:maj` après avoir regardé les écarts.
- **Tests de l'application qui écrivent une date ou un nombre** dans un champ du socle : ils écrivent désormais `22/11/2026` (ou `1,5`), plus `2026-11-22`. Les tests de parcours qui vérifient `toHaveValue('2026-11-22')` attendent `22/11/2026` ; ceux qui tapent caractère par caractère (`pressSequentially`) sur un ancien champ natif sont à revoir.
- **`ChampDate` et `ChampNombre`** : un `id` passé par l'application garde la priorité (il n'est plus écrasé) ; `ChampNombre` pose lui-même `inputMode="decimal"`, un `inputMode` passé par l'application est ignoré.
- **Date du jour en V2 et V3** : ces variantes travaillent aussi sur un dossier réel ; `?today=` y est donc ignoré comme en V1. Les tests qui s'en servaient passent par la démonstration ou par `DATE_DEMO`.
- **`DATE_DEMO` déjà déclarée par l'application** : la mise à jour garde la sienne et retire la déclaration par défaut du kit (sinon la construction échoue sur une déclaration en double).
- **Fiches en lecture dans un panneau latéral** : une application qui avait réglé ses fiches pour que le panneau prenne le focus à l'ouverture ajoute `focusInitial="panneau"` sur ces `Drawer` (les formulaires de création gardent le défaut).
- **Recherche Ctrl+K** : elle ne propose plus ce que le rôle ne peut pas ouvrir ; un test qui cherchait un écran avec un compte sans droit est à adapter.
- **Seuils de performance** : `npm run perf` mesure maintenant un vrai écran ; un poste lent peut faire apparaître un dépassement qui passait inaperçu.
- **Route `/vitrine/performance`** : une application qui avait créé sa propre route à cette adresse doit la renommer, sinon le registre des écrans refuse le doublon au démarrage.
- **Socle retouché dans l'application** (`Shell`, `ChampDate`, `Table`…) : la fusion le signale ; garder la version du kit quand la retouche y est déjà reprise.
- **Rôles et vocabulaire** (« projet », sections du menu) restent dans l'application : une application qui les a changés garde ces fichiers en conflit à chaque mise à jour (paramétrage prévu dans une version suivante).

## Vérifications

- `#/vitrine` (en `npm run dev`) montre les nouveaux composants.
- `npm run garde-fous` et `npm run check:lot` sont verts.
