---
applyTo: "src/core/storage/**,src/core/store/**,src/core/auth/**,src/**/data/**,server/**,supabase/**"
---

- Les modules écrivent par `data/actions.ts` (`creerActionsCollection` de `@core/store`) et lisent par `useApp` / `recordsDe` ; jamais `src/core/storage` ni une implémentation de variante (`server/`, `supabase/`).
- Toute modification est une **mutation pure rejouable** (`modifier(id, (objet) => …)`) : le dépôt la rejoue en cas de conflit de version, puis affiche un message clair.
- Chaque écriture passe par le dépôt du socle : verrou, validation Zod, version, copie avant écriture, journal ; elle est annulable (Ctrl+Z).
- Nouvelle collection : `definirCollection(...)` dans `data/schema.ts` du module + augmentation de `RecordsParCollection` ; elle est alors chargée, sauvegardée, démontrée et éditable sans autre code.
- Mots de passe : jamais en clair (V1 : PBKDF2 WebCrypto 600 000 itérations ; V2 : vérifiés par le serveur ; V3 : Supabase Auth, aucune empreinte gardée). Aucune clé secrète côté navigateur (V3 : seule la clé publique `anon`).
- V2 et V3 : les droits sont vérifiés côté serveur (`server/droits.ts`) ou par la base (`supabase/migrations/`). Un droit ajouté à un module qui touche l'écriture se reporte aussi là, avec ses tests.
- Détails de la variante retenue : `docs/socle/STOCKAGE_SECURITE.md` et `docs/socle/SOCLE-PRECODE.md`.
