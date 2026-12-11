---
name: regles-metier
description: Méthode pour écrire et coder une règle métier de ce dépôt. À utiliser au cadrage (rédaction de docs/BUSINESS_RULES.md) et dans toute tâche Fxx qui implémente ou modifie une règle R-<MODULE>-NN, un calcul, un statut, une échéance, un contrôle de saisie ou une contrainte entre objets.
---

# Règles métier — de la phrase au test

Une règle métier est ce qui distingue l'application d'un tableur. Elle doit être **écrite** (docs/BUSINESS_RULES.md), **codée en fonction pure** (`src/modules/<module>/domain/`) et **prouvée par des tests** qui la nomment. Le contrôle `npm run tracabilite` refuse une tâche cochée dont une règle n'a pas de test qui cite son identifiant.

## 1. Écrire la règle (cadrage, docs/BUSINESS_RULES.md)

Gabarit : `docs/templates/BUSINESS_RULES.template.md`. Pour chaque règle :

| Élément | Exigence |
|---|---|
| Identifiant | `R-<MOD>-NN` (module en majuscules, numéro sur 2 chiffres au moins), jamais réutilisé, dans le titre `### R-CTR-01 · <titre>` |
| Énoncé | Une phrase par condition ; « si … alors … sinon … » ; ordre de priorité explicite quand plusieurs cas se recouvrent |
| Exemple chiffré | Données d'entrée concrètes → résultat attendu exact (montant, date, statut). Il deviendra le premier test, **à l'identique** |
| Cas limites | Au moins : valeur absente, zéro ou liste vide, bornes (date de fin = date de début, seuil atteint pile), donnée aberrante (date 1900, montant négatif) |
| Qui et quand | Rôle qui déclenche, moment (à la saisie, à l'enregistrement, à l'affichage, chaque nuit) |

Une phrase ambiguë (« les contrats en retard », « un montant important ») devient une **question au cadrage** avec une proposition chiffrée (« en retard = échéance dépassée d'au moins 1 jour ouvré ? »). Ne jamais deviner un seuil.

## 2. Coder la règle (tâche Fxx)

1. **Fonction pure** dans `domain/regles.ts` (ou un fichier `domain/<theme>.ts`) : entrées → sortie, sans React, store, stockage, `Date.now()` ni hasard. La date du jour, l'utilisateur ou les paramètres sont des **arguments**.
2. **Nom métier** : `estEnRetard(contrat, aujourdhui)`, `montantRestant(facture, paiements)`, pas `calcul1`.
3. **Types fermés** : statuts en union de littéraux (`'Brouillon' | 'Signé'`), jamais de chaîne libre ; montants en centimes entiers si des additions répétées interviennent ; dates en `AAAA-MM-JJ`.
4. **Une règle = un endroit** : l'écran, l'export Excel et les contrôles d'import appellent la même fonction. Jamais de recopie de la condition dans un composant.
5. **Contrôle de saisie** : si la règle refuse une saisie, elle renvoie un motif lisible (« La date de fin précède la date de début. »), affiché par le formulaire ; le schéma Zod de `data/schema.ts` ne porte que la forme (types, formats), pas la règle.
6. **Changement d'état** : une transition interdite (« Signé » → « Brouillon ») est refusée par une fonction `transitionAutorisee(de, vers, role)` testée sur toute la matrice.

## 3. Tester la règle

Fichier `domain/<nom>.test.ts`. Le **titre** du `describe` ou du `it` cite l'identifiant : c'est ce que lit la traçabilité.

```ts
describe('R-CTR-03 · Contrat en retard', () => {
  it('exemple du document : échéance 2026-03-10, jour 2026-03-11 → en retard', () => {
    expect(estEnRetard({ echeance: '2026-03-10', statut: 'En cours' }, '2026-03-11')).toBe(true);
  });
  it('le jour même de l’échéance → pas en retard', () => { /* … */ });
  it('contrat signé → jamais en retard', () => { /* … */ });
  it('échéance absente → pas en retard', () => { /* … */ });
});
```

| Exigence | Pourquoi |
|---|---|
| L'exemple du document, valeurs identiques | La règle codée est celle qui a été validée |
| Un test par cas limite de la règle | Ce sont eux qui cassent en production |
| Le test vérifie une **valeur**, pas l'absence d'erreur | Un test qui passerait avec un code faux ne prouve rien (grille de relecture G2, G11) |
| Tables de cas avec `it.each` pour les matrices (transitions, barèmes) | Toute la matrice est couverte, lisiblement |
| Pas de date du jour réelle | Résultat stable, quel que soit le jour où le test tourne |

La couverture du domaine doit rester ≥ 90 % (`npm run check:lot`).

## 4. Modifier une règle existante

1. Mettre à jour d'abord `docs/BUSINESS_RULES.md` (énoncé, exemple, cas limites) et noter la raison dans `docs/DECISIONS.md`.
2. Adapter les tests **avant** le code : ils doivent échouer avec l'ancien code.
3. Vérifier les données existantes : si la nouvelle règle rend des objets invalides, prévoir leur traitement (migration, contrôle signalé à l'administrateur), jamais un échec silencieux au chargement.

## 5. Avant de cocher la tâche

- [ ] Chaque `R-…` de la tâche : fonction pure + exemple du document + cas limites testés, titres de tests qui citent l'identifiant
- [ ] Aucune condition métier recopiée dans `ui/` (recherche du libellé ou du seuil dans le diff)
- [ ] `npm run tracabilite` et `npm run check:tache` verts
