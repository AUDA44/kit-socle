# Passer une application au Kit Socle v20

> Note de mise à jour (procédure générale : `docs/socle/MISE-A-JOUR-KIT.md`, commande `/mettre-a-jour-kit`). Mise à jour garantie depuis la v12.2.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| Accessibilité WCAG 2.2 | Les tests automatiques de fin de lot (axe-core) portent sur les WCAG 2.2 niveaux A et AA, au lieu des WCAG 2.1. Nouveau contrôle automatique principal : la taille des cibles cliquables (critère 2.5.8, au moins 24 × 24 px) |
| Documents de conformité et rapport qualité | Ils citent les WCAG 2.2 |
| Rapport qualité vérifié | Plus aucun contrôle marqué conforme sans preuve : le contrôle complet écrit `reports/etapes.json` (commit et modifications), le rapport ne s'y fie que pour le même code ; chaque contrôle cite sa référence (norme ou choix du kit) ; nouveau contrôle « failles des outils de construction » ; score de mutation enfin lu (`reports/mutation/mutation.json`) |
| Accessibilité étendue | Accueil testé dans chaque thème, en clair et en sombre ; palette, fenêtre et formulaire en erreur testés ; focus visible exigé à 3:1 au moins ; ordre de tabulation (aucun tabindex positif) ; mode couleurs forcées ; contrastes du texte secondaire et du focus de chaque thème |
| V2 : lecture par projet | Un compte ne lit que les projets où il a un rôle (comme en V3) ; l'administrateur et un rôle global « * » lisent tout |
| Dépendances | cohérence du verrou `package-lock.json` avec `package.json` contrôlée par le rapport ; ESLint bloque aussi sur les avertissements ; postcss et dépendances indirectes mises à jour |
| CSP V3 | Connexions limitées à l'adresse exacte du projet Supabase quand `VITE_SUPABASE_URL` est connue au build |
| Option de cadrage « charte Orange » | `docs/socle/CHARTE-ORANGE.md` : règles publiques d'Orange (WCAG 2.2 AA, va11ydette, charte et Boosted, RGESN) et documents internes à fournir pour vérifier les exigences internes d'Orange |

## Points d'attention

- **Nouvelles erreurs possibles en fin de lot** : un bouton ou une icône cliquable de moins de 24 × 24 px, ajouté par l'application, est désormais signalé. Agrandir la zone cliquable (pas forcément l'icône).
- **Rapport qualité plus sévère** : sans `npm run check:lot` complet sur le code actuel, plusieurs contrôles passent à « à améliorer ». Les parcours du kit et les tests des modules du kit ne comptent plus pour l'application.
- **Avertissements ESLint** : ils bloquent désormais le contrôle ; corriger ceux de l'application.
- **Focus** : un contour de focus trop pâle sur son fond (moins de 3:1) est signalé ; vérifier les composants propres à l'application.
- **V2** : un compte sans rôle global ne voit plus les projets où il n'a pas de rôle ; vérifier les comptes.
- **Les tests automatiques ne suffisent pas** : plusieurs critères ajoutés par les WCAG 2.2 (focus non masqué, glisser-déposer avec alternative, authentification accessible) relèvent de l'audit humain.
- **Application pour Orange** : la conformité aux exigences internes d'Orange (sécurité, DPO, écoconception, hébergement) ne peut être vérifiée qu'avec les documents d'Orange, déposés dans `docs/references/`.
