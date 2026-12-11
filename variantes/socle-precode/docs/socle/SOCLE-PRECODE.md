# Socle précodé (V1, V2 et V3)

Quelle que soit la variante, le socle n'est pas construit par l'agent : il est **livré déjà codé et testé**, repris de l'application Pilote et rendu générique. Les tâches S01 à S09 deviennent des tâches de **vérification et d'adaptation** au métier (voir `plan/socle/`). L'agent commence ainsi beaucoup plus tôt les modules métier.

## Ce qui change selon la variante

Le socle range toujours ses données comme dans un dossier partagé (fichiers JSON des collections, verrous, copies avant écriture, journal). Seul l'**accès** à ces fichiers change : les modules métier sont identiques dans les trois variantes.

| | V1 · Local | V2 · Serveur interne | V3 · Supabase |
|---|---|---|---|
| Accès aux données (`src/core/storage`) | `FsaAdapter` : dossier partagé choisi dans le navigateur | `HttpAdapter` : API du serveur (`server/`), fichiers rangés dans SQLite | `SupabaseAdapter` : collections rangées **objet par objet** dans PostgreSQL, autres fichiers dans une table |
| Démarrage (`src/core/app/demarrage/acces.ts`) | Choix et autorisation du dossier | Connexion au serveur ; bouton « Réessayer » | Connexion à Supabase ; bouton « Réessayer » |
| Vérification du mot de passe | Dans le navigateur (empreintes PBKDF2 de `users.json`) | Par le serveur (mêmes empreintes, jamais envoyées aux autres comptes) | Par Supabase Auth (aucune empreinte gardée) |
| Droits | Affichage selon le rôle ; protection réelle = droits du dossier partagé | **Vérifiés par le serveur** à chaque requête | **Vérifiés par la base** (fonctions et sécurité par ligne) |
| Journal | Fichiers `_journal/` | Fichiers `_journal/` | Fichiers `_journal/` + table `journal` (un enregistrement par objet modifié, par déclencheur) |
| Détail | `docs/socle/STOCKAGE_SECURITE.md` | `docs/socle/STOCKAGE_SECURITE.md` | `docs/socle/STOCKAGE_SECURITE.md` |

La session auprès du serveur ou de Supabase passe par le contrat `SessionDistante` (`src/core/storage/sessionDistante.ts`), branché dans `SessionProvider`.

## Ce qui est fourni

| Domaine | Dossier | Contenu |
|---|---|---|
| Coquille | `src/core/app` | Menu latéral construit depuis le registre, routes par ancre (`#/…`), page d'accueil, recherche globale (Ctrl+K), mode présentation (P), raccourcis, bandeaux du dépôt, écrans de démarrage |
| Registre | `src/core/registry` | `ModuleDefinition` : routes, menu, droits, collections, recherche, raccourcis, initialisation |
| Bus | `src/core/events` | Bus typé synchrone ; chaque module complète `EventMap` |
| Composants | `src/core/ui` | Boutons, cartes, indicateurs, champs, filtres, dialogues, tiroirs, tableaux, étiquettes, notifications, icônes |
| Données | `src/core/storage` | Accès aux données de la variante, dépôt JSON (verrous, versions, rejeu, copies avant écriture, journal), synchronisation entre postes, instantanés, restauration, migrations |
| Domaine commun | `src/core/domain`, `src/core/projet` | Types, schémas Zod avec messages en français, identifiants (`PREFIXE-001`), projets, listes de valeurs du projet (`listeDuProjet`) modifiables par l'administrateur |
| Comptes | `src/core/auth` | Empreintes PBKDF2, premier administrateur et compte de secours, connexion (5 essais puis 30 s d'attente), « Rester connecté », droits par rôle et par projet |
| Store | `src/core/store` | État de l'application (Zustand), annuler / rétablir |
| Annuaire | `src/core/annuaire`, `src/core/calendar` | Personnes (import Excel compris), jours fériés, jours ouvrés, semaines |
| Excel | `src/core/excel` | Lecture, détection de colonnes d'après les alias du module, contrôles, fusion, export de vues, export par modèle |
| Administration | `src/modules/admin` | Utilisateurs (dont ajout en masse), annuaire et rattachements, projets, données (instantanés, verrous, journal, éditeur JSON, purge), données personnelles (RGPD) |
| Conformité | `src/core/conformite`, `src/conformite.json` | Choix D6 du cadrage ; mention d'information sur l'écran de connexion ; durée de conservation du journal, comptes désactivés à supprimer, export des données d'une personne (onglet « Données personnelles ») ; documents générés par `npm run conformite` (skill `conformite`) |
| Démonstration | `src/demo`, `#/demo` | Dossier fictif en mémoire, un compte par rôle (mot de passe `demo2026`) |
| Thèmes | `src/core/themes` (kit) | Le socle utilise les thèmes du kit ; ses couleurs sont dérivées des variables du thème actif (`src/styles/socle.css`) |

## Contrats à connaître pour écrire un module

1. **Créer le squelette** : `npm run nouveau-module -- <id> "<Nom>" [PREFIXE]`. Il déclare la collection, la route, l'entrée de menu, les droits, la recherche globale et un événement, puis enregistre le module dans `src/modules/index.ts`.
2. **Collection** : `definirCollection({ nom, fichier, niveau: 'projet', cle, ordre, schema, demo })` et augmentation de `RecordsParCollection` (type des objets). Le dépôt, les instantanés, la démonstration et l'éditeur JSON la prennent en charge automatiquement.
3. **Écriture** : uniquement par `depot.mutate(collection, fonction)` depuis la couche `data/` du module (jamais depuis `ui/`).
4. **Droits** : déclarés par le module (`droits`), vérifiés par `peut(...)`. Un droit `proprietaire: true` permet à la personne liée au compte de modifier ses propres objets.
5. **Recherche globale** : `recherche: (etat) => [...]` dans la définition du module.

## À adapter au cadrage

| Élément | Où |
|---|---|
| Nom de l'application | `src/core/app/marque.ts` et `appFile` dans `package.json` |
| Rôles, sections du menu, mot « projet » | `src/parametres.ts` (v19) : liste des rôles (code, libellé, alias d'import, qui gère les données, qui voit l'administration, qui n'a aucun droit de responsable), rôle par défaut, anciens codes, `SECTIONS_MENU`, `MOT_PROJET`. Fichier de l'application, jamais modifié par une mise à jour ; le démarrage refuse un fichier incohérent. Ne plus modifier les rôles ni les sections dans les fichiers du socle |
| Listes de valeurs | dans chaque module : `listeDuProjet(listes, 'cle', VALEURS_PAR_DEFAUT)` ; l'administrateur les modifie dans `projet.json` (Administration › Données) |
| Page d'accueil | `src/core/app/AccueilPage.tsx` (ou route `/accueil` d'un module) |
| Annuaire de démonstration | `src/demo/personnes.json` |
| Données personnelles, conservation, contacts (D6) | `src/conformite.json`, puis `npm run conformite` |

## Thèmes (S12 à S17)

Le mode clair / sombre de chaque utilisateur et le choix du thème par l'administrateur (S12) sont faits : onglet **Administration › Apparence** (`src/modules/admin/ui/Apparence.tsx`), réglages dans la collection racine `parametres` (`_admin/parametres.json`, `src/core/apparence/`), appliqués en direct à tous les postes (`SynchroApparence`). S11 (bibliothèque d'interface, graphiques `@core/ui/graphiques`, vues métier, mouvement, fonds animés, vitrine `#/vitrine` en développement) et S12 se vérifient dans S00. S13 à S17 (thèmes avancés) restent à construire selon le profil.

## Taille du fichier livré

Le socle précodé embarque l'Excel et l'éditeur JSON : le budget du fichier est porté à 4,5 Mo dans les trois variantes (`package.json` « budget » ; environ 3,75 Mo en V1 et V2, 4 Mo en V3 avec le client Supabase).

## Maquette (cadrage express)

Au cadrage express, l'agent montre une **maquette cliquable** avant de coder les règles métier (`docs/cadrage/QUESTIONS.md`) :

| Élément | Rôle |
|---|---|
| `npm run nouveau-module -- <id> "<Nom>" <PREFIXE> --maquette "<champs>" [--vues "<vues>"]` | Module complet et conforme : liste avec filtre (premier champ en liste), fiche détaillée, formulaire de création, exemples de démonstration (8, ou 16 avec des vues, datés autour du jour de création), tests des règles de base. Champs : `nom:texte`, `nombre`, `date`, `booleen`, `liste(A\|B\|C)`, `ref(<module>)` (lien vers un module maquette créé avant), exemples réalistes `texte(A\|B)` et `nombre(7\|14)`. Vues : `kanban:<liste>`, `calendrier:<date>`, `indicateurs` (cartes et graphiques), `export` (Excel), `notification:<liste>=<valeur>` (avis dans la cloche). Un lien maquette lit directement la collection liée : la tâche Fxx le remplace par le sélecteur public du module lié |
| `npm run theme-couleurs -- <id> "<Nom>" "#RRGGBB" … [--defaut]` | Thème Glassy aux couleurs d'une marque (1 à 4 couleurs) : couleur principale foncée ou éclaircie là où elle sert de texte (AA), couleurs des graphiques à 3:1, couleur d'origine sur le logo et la progression ; inscrit au registre, thème par défaut avec `--defaut` |
| `MAQUETTE` dans `src/core/app/marque.ts` | Vrai pendant la maquette : bandeau « Maquette » sur chaque écran. Repassé à faux quand la construction commence |
| Mode démonstration | La maquette se montre sans dossier, serveur ni Supabase : « Démonstration » sur l'écran d'accueil |

Rien n'est jeté : les tâches Fxx partent des modules maquette et les complètent (champs confirmés, règles, droits, tests).
