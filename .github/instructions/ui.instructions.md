---
applyTo: "src/**/ui/**,src/core/app/**"
---

- Avant d'éditer : suivre `.github/skills/interface-socle/SKILL.md` (contraintes, skills ui-ux-pro-max / impeccable / motion-design, critères) et relire `.github/skills/impeccable/reference/craft-floor.md`.
- Surfaces : `.surface` (cartes, menu, en-tête, popovers, dialogues), `.surface-plate` (éléments répétés, sans flou), `.champ` ; jamais de fond, rayon, ombre ou flou en dur ; vérifier l'écran dans les 2 thèmes × 2 modes (`docs/socle/THEMES.md`).
- Composer les briques de `@core/ui` ; couleurs uniquement via les variables de `src/styles/themes/` ; thèmes clair et sombre ; motion et accessibilité de `docs/socle/UI_SYSTEME.md`.
- Un écran lit par les sélecteurs et écrit par `data/actions.ts` du module ; toast avec « Annuler » après écriture ; messages clairs en cas de verrou, conflit ou droit insuffisant.
- États vide, chargement, erreur et lecture seule ; aucun bouton sans effet ; `data-testid` stables pour les E2E.
