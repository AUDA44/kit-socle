# Import / export Excel générique (socle)

Le socle fournit le moteur (`@core/excel`) ; chaque module écrit son import et son export avec ses outils (méthode : skill `.github/skills/import-excel/SKILL.md`). Le contrat précis par fichier et par onglet de l'application est écrit au cadrage dans `docs/EXCEL.md`.

## Moteur (`src/core/excel`)

- Lecture en mémoire du fichier déposé (champ fichier ou glisser-déposer, plusieurs fichiers) avec **ExcelJS** ; le classeur source n'est jamais modifié.
- Valeurs : résultat des formules, texte des cellules riches, URL des hyperliens (y compris formule `HYPERLINK`), dates Excel et dates texte `jj/mm/aaaa`.
- **Détection** : `detecterEntetes` trouve la ligne d'en-tête et les colonnes d'après les alias du module et ses colonnes obligatoires ; l'import du module reconnaît ses onglets.
- **Colonnes repérées par leur titre** dans les 10 (ou 15) premières lignes, sans accents, sans casse, espaces normalisés ; ordre libre ; colonnes obligatoires manquantes → onglet refusé avec message.
- Contrôles déclarés par l'importeur (dates invalides ou hors 2000–2099, incohérences, valeurs inconnues de liste, doublons, variantes d'un même libellé) → affichés groupés avec action proposée et « Voir les lignes ».
- Rapprochement des personnes avec l'annuaire (nom, prénom, alias, e-mail).

## Parcours d'import (construit par le module avec le moteur)

1 Fichiers → 2 Onglets reconnus → 3 Colonnes et contrôles (correspondance éditable, normalisations, personnes) → 4 Fusion et écriture. Rien n'est écrit avant l'étape 4 ; l'écriture passe alors par les actions du module et le dépôt du socle (verrou, version, copie avant écriture, journal), fichier par fichier. Le modèle de correspondance validé (`appliquerCorrespondances`) est mémorisé pour le prochain import.

## Fusion

| Mode | Effet |
|---|---|
| Fusionner par clé (défaut) | Rapprochement par l'identifiant déclaré ; seuls les champs modifiés dans Excel depuis le dernier import sont mis à jour (empreinte par ligne) ; les champs propres à l'application sont conservés |
| Ajouter seulement | Crée les clés absentes |
| Tout remplacer | Remplace les collections importées (premier import) |

Conflit = champ modifié dans l'application **et** dans Excel → choix ligne à ligne.

## Export

Classeur au format d'origine **par modèle** : le fichier importé est conservé et seules les cellules de saisie des onglets importés sont réécrites, le reste (graphiques, formules, validations, mises en forme) restant identique octet pour octet, ce qui permet le retour arrière vers Excel ; export de la vue affichée en xlsx et csv (`;`, UTF-8 avec BOM) ; téléchargement par `Blob` (compatible `file://`). Test d'aller-retour obligatoire : export puis réimport en fusion = 0 modification.
