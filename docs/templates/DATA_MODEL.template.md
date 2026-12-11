# Modèle de données — <Nom>

Enveloppe commune et règles : `docs/socle/STOCKAGE_SECURITE.md`. Champs calculés jamais stockés.

## Collections
| Fichier | Module propriétaire | Clé | Volume attendu |
|---|---|---|---|

## <collection>.json — module <x>
```ts
interface <Entite> {
  ref: string;            // '<PREFIXE>-001', clé lisible
  // un champ par ligne, type précis, commentaire = règle ou liste de valeurs
}
```
