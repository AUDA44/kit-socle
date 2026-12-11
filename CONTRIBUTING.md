# Contribuer

Les retours sont les bienvenus, qu'ils viennent d'un essai rapide ou d'une application en production.

## Le plus utile

1. **Une issue** pour un bug, une question ou une idée : décrivez la variante (V1, V2 ou V3), la version du kit (`kit.json`) et ce que vous attendiez.
2. **Une leçon** tirée d'une application construite avec le kit : `npm run lecons:exporter` produit un fichier `reports/lecons-<date>.json` sans donnée personnelle. Joignez-le à une issue.
3. **Une pull request** pour une correction ciblée. Pour une évolution plus large, ouvrez d'abord une issue pour en parler : le kit suit une architecture précise (voir `docs/socle/`) et certains fichiers sont protégés (`tools/garde-fous.mjs`).

## Avant une pull request

```bash
npm install
npm run check
```

Le contrôle doit être vert. Si vous touchez un fichier protégé, le contrôle le signale : expliquez la raison dans la pull request.

## Règles

- Aucune donnée réelle ni aucun secret dans le dépôt.
- Le texte du kit est en français.
- En proposant une contribution, vous acceptez qu'elle soit publiée sous la licence du projet (Apache 2.0).

## Contributing (English)

Issues and pull requests are welcome. Run `npm install && npm run check` before opening a pull request, and open an issue first for larger changes. Contributions are licensed under Apache 2.0.
