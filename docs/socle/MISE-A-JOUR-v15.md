# Passer une application au Kit Socle v15

> Note de mise à jour d’une application construite avec une version antérieure du kit (v12 à v14). Elle fait foi pour le prompt de mise à jour : fichiers à remplacer, commandes, vérifications. Aucun module métier n’est concerné.

## Ce qui change

| Évolution | Effet dans l’application |
|---|---|
| Audit RGAA 4.1.2 complet | Référentiel officiel (106 critères, tests) ; statuts saisis dans `docs/conformite/RGAA-AUDIT.json` ; grille `GRILLE-RGAA.md` avec bilan et taux ; déclaration d’accessibilité remplie automatiquement une fois l’audit terminé |
| Rapport qualité | Contrôle « Audit RGAA 4.1.2 » (avancement, taux) et bilan RGAA dans `reports/qualite.json` ; tests de droits mieux repérés (« droits de mutation » ou « droits d’auteur » ne comptent plus) |
| Écran Qualité (module optionnel, D8 = B) | Carte « Audit RGAA » et bouton « Exporter en PDF » (vue A4 imprimée par le navigateur, sans bibliothèque) |

## Fichiers

| Fichier | Action |
|---|---|
| `config/rgaa-4.1.2.json` | Ajouter (nouveau, protégé) |
| `tools/conformite.mjs`, `tools/conformite.test.mjs` | Remplacer |
| `tools/rapport-qualite.mjs`, `tools/rapport-qualite.test.mjs` | Remplacer |
| `tools/garde-fous.mjs` | Remplacer (le référentiel RGAA devient protégé) |
| `.github/skills/conformite/SKILL.md` | Remplacer |
| `modules-optionnels/qualite/` (dossier entier) | Remplacer |
| `docs/socle/MISE-A-JOUR-v15.md` | Ajouter |
| `MODE-OPERATOIRE.md` | Remplacer si non modifié localement, sinon reporter la phrase sur l’écran Qualité |

Règle : un fichier modifié localement depuis la version du kit d’origine n’est jamais écrasé ; on montre la différence et on fusionne avec l’accord de l’utilisateur.

## Commandes, dans l’ordre

1. `npm run module-optionnel -- qualite --maj` (seulement si le module Qualité est installé).
2. `npm run conformite` : crée `docs/conformite/RGAA-AUDIT.json` (106 critères « à tester ») ou le complète sans perdre les statuts saisis, puis régénère la grille et la déclaration.
3. `npm run garde-fous:valider "Kit v15 : RGAA 106 critères et export PDF"` : **par l’utilisateur** (terminal ou Codespace), jamais par l’agent de l’application.
4. `npm run check:lot`.

Tant que l’étape 2 n’a pas été faite, `check:lot` et le déploiement échouent (RGAA-AUDIT.json absent, grille périmée) : c’est attendu. Un audit encore « à tester » ne bloque pas : il donne un avertissement et le contrôle « Audit RGAA » reste « à améliorer ».

## Vérifications

- `docs/conformite/GRILLE-RGAA.md` commence par « Grille d’audit RGAA 4.1.2 » et liste 106 critères.
- `reports/qualite.json` contient `"rgaa"` (total 106).
- Fichier livré ouvert directement : l’écran Qualité (menu « Qualité », réservé aux administrateurs) affiche la carte « Audit RGAA » ; « Exporter en PDF » ouvre l’aperçu d’impression A4, sans menu ni décor, avec la synthèse, le radar, les scores, les priorités, l’audit RGAA, l’empreinte et les contrôles par domaine.
