# Application pour Orange (option de cadrage « charte Orange »)

> À appliquer quand l'application est destinée au groupe Orange (Orange, Orange Business…). Choisie au cadrage, question A8.

## Ce que le kit couvre d'après les règles publiques d'Orange

| Domaine | Règle publique d'Orange | Ce que fait le kit |
|---|---|---|
| Accessibilité | Pages du groupe conformes aux WCAG 2.2 niveau AA, sans point bloquant après test des fonctions principales ([a11y-guidelines.orange.com](https://a11y-guidelines.orange.com/fr/web/)) | Tests automatiques WCAG 2.2 A et AA (axe-core) à chaque fin de lot : tous les écrans dans deux thèmes (classique clair, glassy sombre), l'accueil en clair et en sombre dans les thèmes principaux (dans chaque thème en finition, sur GitHub ou quand un thème change), fenêtres et formulaires en erreur ; au clavier, lien d'évitement, focus visible d'au moins 3:1, absence de piège, couleurs forcées. Un audit humain reste nécessaire (les tests automatiques ne couvrent qu'une partie des critères) |
| Audit d'accessibilité | Grille d'audit Orange « va11ydette » ([la-va11ydette.orange.com](https://la-va11ydette.orange.com/)), correspondance RGAA ↔ WCAG publiée par Orange | Grille RGAA 4.1.2 générée (`docs/conformite/GRILLE-RGAA.md`) ; l'auditeur peut utiliser la va11ydette à la place |
| Charte graphique | Règles de design Orange (couleurs, typographie, navigation web) et bibliothèque Boosted ([boosted.orange.com](https://boosted.orange.com/)) | Thème aux couleurs Orange : `npm run theme-couleurs -- orange "Orange" "#FF7900" --defaut` (lisibilité AA garantie). Typographie et composants Boosted non repris : à vérifier par le référent design |
| Écoconception | Démarche interne inspirée du RGESN | Auto-évaluation RGESN partielle générée (points garantis par le kit ; les autres critères à évaluer), sobriété mesurée par écran |
| RGPD | Réglementation commune | Registre, information, durées de conservation, absence de traceurs |

## Exigences internes Orange : documents à fournir

Le kit ne connaît que les règles **publiques** d'Orange. Pour vérifier la conformité aux exigences **internes** (politique de sécurité du groupe, exigences applicatives de sécurité, procédures du DPO, méthode interne d'écoconception, règles d'hébergement), il faut **fournir les documents d'Orange** :

1. les déposer dans `docs/references/` (jamais de document confidentiel dans un dépôt public ou partagé hors d'Orange) ;
2. demander à l'agent Expert une comparaison point par point avec le rapport qualité (`reports/qualite.json`) et les documents de `docs/conformite/` ;
3. consigner les écarts et leur traitement dans `docs/DECISIONS.md`.

Sans ces documents, l'application ne peut pas être déclarée conforme aux exigences internes d'Orange : seulement aux règles publiques ci-dessus.
