# Catalogue des vues proposées au cadrage

Chaque module choisit ses vues dans ce catalogue. Une vue retenue est livrée **complète** (lecture, interactions d'écriture listées, filtres, états vides, tests).

| Vue | Usage typique | Interactions d'écriture | Brique |
|---|---|---|---|
| **Liste** | Tout ensemble d'objets | Tri, colonnes choisies, édition rapide de cellules, sélection multiple et actions groupées, export xlsx/csv | TanStack Table |
| **Fiche** (panneau latéral) | Détail d'un objet | Édition des champs, workflow de statut, commentaires, liens, historique (journal), navigation ← → | Drawer |
| **Formulaire / assistant** | Création, opérations en plusieurs étapes (clôture, import) | Étapes, validation Zod, récapitulatif avant écriture | Assistant |
| **Kanban** | Objets à statut | Glisser-déposer (souris, clavier, tactile) qui change le statut, couloirs, colonnes par phase / statut / autre champ | dnd-kit |
| **Gantt** | Tâches datées, jalons, dépendances | Déplacer, redimensionner, avancement, dépendances, zoom | maison (DOM + SVG) |
| **Calendrier** | Événements, échéances, absences | Créer en cliquant, déplacer, vues mois / semaine | maison |
| **Carte de chaleur** | Charge, occupation, couverture | Clic = détail ; réaffecter par glisser | maison |
| **Tableau de bord** | Indicateurs, suivi, comité | Filtres, clic sur un chiffre = liste filtrée, mode présentation | Recharts + KpiCard |
| **Frise / chaîne** | Itérations, campagnes, versions | Création de l'élément suivant depuis le précédent | maison |
| **Import Excel** | Reprise de l'existant | Correspondance des colonnes, contrôles, fusion, conflits | `core/excel` |
| **Export / impression** | Diffusion, archivage | Classeur au format d'origine, PDF via vue d'impression | ExcelJS, `@media print` |

Mécanismes transverses disponibles pour tous les modules : recherche globale, vues enregistrées, journal et historique d'un objet, notifications internes (bandeau « changements reçus »), annuler / rétablir, mode démo, sauvegardes.

Mécanismes **dépendant de la variante** (voir `VARIANTES.md`) : e-mails et rappels automatiques, tâches planifiées, accès mobile ou extérieur, temps réel à la seconde — impossibles en V1, disponibles en V2 et V3.
