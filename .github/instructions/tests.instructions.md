---
applyTo: "**/*.test.ts,**/*.test.tsx,tests/**"
---

- Vitest pour domaine, stockage, Excel (fixtures fictives de `fixtures/`). Playwright sur `dist/<appFile>` en `file://` avec `#/demo?today=AAAA-MM-JJ` ; jamais le sélecteur de dossier natif.
- Import en E2E : `page.setInputFiles()` sur l'assistant d'import.
- Chaque test E2E vérifie l'absence d'erreur console. Fuseau et locale fixés dans `playwright.config.ts`.
