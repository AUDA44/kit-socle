# Mise à jour vers la v24.3 — dépendances corrigées

Version de maintenance : deux dépendances indirectes sont forcées sur leur version corrigée (`overrides` de `package.json`), suite aux alertes Dependabot du dépôt public.

| Paquet | Amené par | Avant → après | Alerte |
|---|---|---|---|
| `uuid` | exceljs (import et export Excel) | 8.3.2 → 11.1.1 | Contrôle de taille manquant dans les fonctions v3, v5 et v6 utilisées avec un tampon (exceljs n'utilise que la v4 : non exploitable, corrigé par précaution) |
| `qs` | Stryker (mutation, à la demande) | 6.15.1 → 6.16.1 | Plantage de `qs.stringify` sur certains tableaux (outil de test seulement) |

Restent ouvertes, sans correctif compatible et non exploitables dans une application du kit (alertes clôturées sur le dépôt public avec cette justification) :

| Paquet | Amené par | Pourquoi ce n'est pas exploitable | Correctif |
|---|---|---|---|
| `glob` 7.x | archiver, via exceljs | archiver ne parcourt jamais de dossiers dans une application : exceljs ne s'en sert que pour fabriquer le fichier Excel | Attendre une version d'exceljs sur un archiver récent |
| `minimatch` 3.x et 10.x | ESLint, Stryker | Outils de développement : rien ne part dans le fichier livré | Attendre ESLint et Stryker |

## À faire à la mise à jour (v24.3)

1. Valider les garde-fous (`package.json` change).
2. `npm install`, puis `npm run check:tache -- --complet`. L'export Excel est couvert par les tests unitaires et e2e.
