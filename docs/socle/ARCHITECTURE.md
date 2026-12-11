# Architecture du socle — monolithe modulaire, 3 variantes d'hébergement

## Principe

Le code est organisé en **modules fonctionnels indépendants** (`src/modules/<fonctionnalité>`) posés sur un **socle commun** (`src/core`), **livré déjà codé et testé** dans les trois variantes (repris de l'application Pilote, rendu générique : `docs/socle/SOCLE-PRECODE.md` après application de la variante). Les modules ne parlent jamais au stockage : ils déclarent leurs collections et écrivent par le **dépôt** du socle. **Les modules (règles, écrans, tests, import Excel) sont identiques dans les 3 variantes** ; seul l'accès aux données change.

| Variante | Accès aux données (`src/core/storage`) | Connexion | Livraison |
|---|---|---|---|
| **V1 · Local** | `FsaAdapter` : fichiers JSON du dossier partagé (File System Access) | Comptes de `_admin/users.json`, mot de passe vérifié dans le navigateur (PBKDF2) | Un fichier HTML ouvert en `file://` |
| **V2 · Serveur interne** | `HttpAdapter` : API du serveur (`server/`, Fastify + SQLite), droits vérifiés par le serveur | Mot de passe vérifié par le serveur, session de 12 h | Serveur Node sur le réseau, qui sert l'application et l'API |
| **V3 · Cloud Supabase** | `SupabaseAdapter` : collections rangées objet par objet dans PostgreSQL, sécurité par ligne, journal par déclencheur | Supabase Auth ; rôles lus dans `_admin/users.json`, vérifiés par la base | Site statique (Vercel, Netlify…) + projet Supabase |

Choix de la variante : `docs/socle/VARIANTES.md` (au cadrage). Mise en place : `node tools/appliquer-variante.mjs v1|v2|v3` (socle précodé commun, puis fichiers propres à la variante). Détails : `docs/socle/STOCKAGE_SECURITE.md` et `docs/socle/DEPLOIEMENT.md` (copiés par le script).

## Arborescence du code

```
src/
├── main.tsx                 point d'entrée : démarrage (accès aux données), session, coquille
├── core/
│   ├── app/                 App, Shell (menu construit depuis le registre), router (hash), recherche Ctrl+K, thèmes,
│   │                        démarrage (acces.ts : propre à la variante), marque.ts (nom, MAQUETTE)
│   ├── registry/            ModuleDefinition, construction du registre
│   ├── events/              bus d'événements typé (EventMap extensible)
│   ├── storage/             StorageAdapter (Fsa, Http, Supabase, Memory), Depot (versions, verrous, copies, journal),
│   │                        instantanés, restauration, synchronisation, SessionDistante (V2, V3)
│   ├── store/               état chargé, sélecteurs (useApp, recordsDe), actions de collection, annulation
│   ├── auth/                comptes, session, permissions (droits déclarés par les modules), écrans de connexion
│   ├── domain/              types communs, schémas Zod, définition des collections, normaliser, identifiants
│   ├── annuaire/            personnes (noyau partagé)
│   ├── projet/              projet.json : listes de valeurs du projet, réglages d'import
│   ├── excel/               lecture / écriture Excel, détection, fusion, export au format d'origine
│   ├── calendar/            jours fériés, jours ouvrés, semaines
│   ├── vues/                vues enregistrées, filtres
│   └── ui/                  composants de base, sans état applicatif
├── modules/
│   ├── index.ts             SEULE liste des modules actifs
│   ├── admin/               administration (utilisateurs, annuaire, projets, données)
│   └── <module>/            index.ts · module.ts · events.ts · domain/ · data/ · ui/ · README.md
└── demo/                    mode démonstration (données en mémoire)
server/                      V2 uniquement : API Fastify + SQLite, droits
supabase/                    V3 uniquement : migrations SQL (tables, RLS, fonctions, journal) et leurs tests
```

## Contrats

```ts
interface ModuleDefinition {
  id: string; nom: string;
  routes: { nom: string; chemin: string; droit: string; ecran: () => ReactNode }[];
  menu: { id: string; section: string; libelle: string; chemin: string; icone: string; ordre: number }[];
  droits: { id: string; libelle: string; roles: Role[] }[];      // rôles : admin, gestionnaire, contributeur, lecteur
  collections: CollectionDeclaree[];                              // le module POSSÈDE ses collections (definirCollection)
  recherche?: (etat) => DocumentRecherche[];                      // objets proposés par Ctrl+K
  raccourcis?: RaccourciModule[];
  initialiser?: (ctx: ContexteModule) => void | (() => void);     // abonnements aux événements
}

// Une collection = un fichier JSON du projet (ou de la racine), validé par Zod.
definirCollection({ nom, fichier, niveau: 'projet' | 'racine', cle, ordre, schema, demo });

// Écritures d'un module : data/actions.ts
const actionsContrats = creerActionsCollection('contrats', (id) => `Contrat ${id}`);
await actionsContrats.creer(objet);          // verrou, validation, version, copie avant écriture, journal, annulation
await actionsContrats.modifier(id, (o) => ({ ...o, statut: 'Signé' }));   // mutation pure, rejouée en cas de conflit
await actionsContrats.supprimer(id);

// Lectures d'un écran
const contrats = useApp((etat) => recordsDe(etat, 'contrats'));
```

Sous ces actions, le **dépôt** (`src/core/storage/repository.ts`) charge (`load`) et modifie (`mutate`) un fichier entier avec contrôle de version, verrou, copie avant écriture et journal ; il s'appuie sur le `StorageAdapter` de la variante (lire, écrire, lister, créer si absent). Les modules n'importent jamais `src/core/storage` directement.

## Règles de dépendance (vérifiées par `npm run deps`)

| Règle | Signification |
|---|---|
| `module-via-index-seulement` | Un module n'importe un autre module que par `src/modules/<autre>/index.ts` |
| `core-independant-des-modules` | `src/core` n'importe jamais `src/modules` |
| `domaine-pur` | `domain/` n'importe ni React, ni store, ni stockage, ni écrans, ni ExcelJS |
| `ui-socle-sans-etat` | `src/core/ui` ne connaît ni store, ni stockage, ni modules |
| `ecriture-par-le-depot` | Un écran n'importe jamais le stockage : il passe par `data/` de son module |
| `pas-de-cycle` | Aucune dépendance circulaire |

Règles de conception : un module **n'écrit que ses collections** ; il agit ailleurs en **publiant un événement** que le module propriétaire écoute ; il lit ailleurs via les **sélecteurs publics** ; **retirer un module** de `src/modules/index.ts` ne casse rien. Nouveau module : `npm run nouveau-module -- <id> "<Nom>" <PREFIXE>` (squelette conforme ; `--maquette "<champs>"` au cadrage express).

## Mode démo, routage, performance

- `#/demo` : données de démonstration des modules en mémoire, un compte par rôle. Identique dans les 3 variantes ; base des tests de bout en bout et de la maquette du cadrage express.
- Routage par hash (`#/module/vue?filtres`), filtres reflétés dans l'URL.
- Changements des autres utilisateurs : relecture toutes les 15 s (toutes variantes).
- Listes longues virtualisées, sélecteurs mémoïsés.
