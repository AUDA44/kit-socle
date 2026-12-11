---
applyTo: "src/**/domain/**"
---

- Fonctions pures : pas de React, store, stockage, ExcelJS ni `Date.now()` direct — la date du jour est passée en paramètre (`aujourdhui: string` ISO).
- Chaque `x.ts` a son `x.test.ts` couvrant les exemples chiffrés de `docs/BUSINESS_RULES.md` (référencer l'identifiant de règle `R-MOD-nn` dans le nom du test) et les cas limites.
- Libellés et listes de valeurs : `listeDuProjet(listes, 'cle', VALEURS_PAR_DEFAUT)` (listes du projet, modifiables par l'administrateur, avec valeurs par défaut du module) ; comparaison via `normaliser()` du socle.
