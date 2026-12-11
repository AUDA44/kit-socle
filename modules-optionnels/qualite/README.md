# Module qualité — rapport de qualité de l'application

Écran « Qualité » : synthèse des contrôles de fin de lot par domaine (sécurité, RGPD, accessibilité, sobriété, compatibilité, dépendances, robustesse, qualité du code), score de chaque domaine, contrôles à traiter en priorité, empreinte carbone estimée de l'ouverture de l'application. Le module est facultatif : il se copie dans `src/modules/qualite/` et s'ajoute à `MODULES` (`src/modules/index.ts`) ; le retirer de `MODULES` le retire du menu, des routes et des droits.

Depuis la v15 : carte « Audit RGAA » (avancement des 106 critères, taux, non-conformités, d'après `docs/conformite/RGAA-AUDIT.json`) et bouton « Exporter en PDF » (vue A4 dédiée imprimée par le navigateur, `ui/Impression.tsx` : synthèse, radar noir et blanc, scores, priorités, audit RGAA, empreinte, contrôles par domaine ; aucune bibliothèque).

Le radar donne le score de chaque domaine (sans écart = 1, à améliorer = ½, non conforme = 0), le détail apparaît au survol et au focus clavier, un clic ou Entrée affiche les contrôles du domaine. Chaque mesure porte sa fiabilité : vérifié (test exécuté), heuristique (détecté, à confirmer), déclaratif (renseigné au cadrage), indicatif (estimation). Aide à la décision, ni certification ni audit officiel.

| | |
|---|---|
| Déclaration | `module.ts` (`MODULE_QUALITE`), exportée par `index.ts` |
| Route | `qualite` (`/qualite`) |
| Entrée de menu | section « Données », ordre 25 |
| Droits déclarés | `qualite.consulter`, `qualite.valider` (rôles `admin` et `qualite`) |
| Collections possédées | `validationsQualite` (racine, `_qualite/validations.json`) : validations manuelles, échantillon d'écrans, audits externes |
| Événements publiés | aucun |
| Données | `data/rapport.genere.json` (format 1), écrit par `node tools/rapport-qualite.mjs --integrer` à chaque `npm run build`, ignoré par git, absent avant le premier contrôle de fin de lot ; il est inclus dans le fichier livré (lisible par qui ouvre ce fichier, sans donnée personnelle) ; `data/exemple.json` est un rapport fictif pour les tests |

Depuis la v21 : onglet « Validation et score » (`ui/Validation.tsx`). Les critères qu'aucun test ne prouve (`domain/criteres.ts` : RGAA 4.1.2 et sa correspondance WCAG 2.1 dans `domain/rgaa.json`, RGESN 2024, RGPD, relecture, exploitation, charte Orange) se valident à l'écran avec nom, date, justification et preuve ; le score (`domain/validation.ts`) sépare la part prouvée par les tests et la part déclarée, moyenne des 8 domaines, alerte au-delà de 30 % déclarés ; « conforme » seulement avec un audit externe saisi de moins de 3 ans ; brouillon de déclaration d’écoconception (`domain/declarationRgesn.ts`). Collection racine `validationsQualite` (`_qualite/validations.json`, `data/schema.ts`), en ajout seul ; export et import du fichier `VALIDATIONS.json` (à committer dans `docs/conformite/`). Droits : `qualite.consulter` et `qualite.valider` pour `admin` et le rôle `qualite` s'il existe dans `src/parametres.ts`.

## Mise à jour du rapport

1. Le contrôle de fin de lot mesure l'application et produit le rapport (`RapportQualite`, format 1).
2. Chaque `npm run build` l'intègre sous `data/rapport.genere.json` avec la version construite (`RapportIntegre`) ; `npm run deployer` reconstruit après les contrôles, donc la version livrée porte le rapport du contrôle qui vient de passer.
3. L'écran compare la version mesurée à la version livrée : « Périmé » et bandeau si elles diffèrent, si des modifications non enregistrées existent, si la version est inconnue (sans git) ou si le rapport n'a pas été produit par un contrôle de fin de lot (`origine`). Sans fichier, l'écran explique comment obtenir une première mesure.

Le rapport est validé à la lecture (`validerRapport`) : un format différent de 1 ou une forme inattendue est ignoré comme un rapport absent.

## Organisation

- `domain/rapport.ts` : types, domaines, scores, niveaux, priorités, tendance, péremption, validation (fonctions pures).
- `domain/empreinte.ts` : empreinte carbone (Sustainable Web Design v4, électricité France ADEME 52 g/kWh, fabrication 494 g/kWh, moyenne mondiale du modèle ; Go = 10⁹ octets) et lettre de poids de page (Digital Carbon Rating, Ko = 1 000 octets).
- `data/charger.ts` : charge le rapport intégré (`import.meta.glob`).
- `ui/` : `PageQualite` (écran), `Radar`, `Empreinte`, `commun` (pastilles et étiquettes). Couleurs uniquement par jetons de thème (`var(--…)` dans le SVG) pour rester lisible dans les thèmes clairs et sombres. Animations coupées par `useMotionReduite()`.
