# Stack du socle (versions figées dans package.json)

| Rôle | Choix | Version |
|---|---|---|
| Livraison | Un seul fichier HTML (V1 : ouvert en `file://` ; V2 : servi par le serveur interne ; V3 : hébergement statique), Edge / Chrome | — |
| Construction | Vite + vite-plugin-singlefile | 5.4.21 / 2.0.3 |
| Langage | TypeScript strict | 5.6.3 |
| Interface | React | 18.3.1 |
| Styles | Tailwind CSS + variables CSS (thèmes clair / sombre) | 3.4.17 |
| Animations | framer-motion | 11.11.17 |
| Icônes | lucide-react (SVG, embarquées) | 1.49.0 |
| Polices | @fontsource/ibm-plex-sans, @fontsource/ibm-plex-mono (sous-ensemble latin, embarquées) | 5.3.0 |
| Skills de design (agent) | ui-ux-pro-max (MIT), impeccable 4.8 (Apache 2.0, sans lanceur), motion-design (MIT), interface-socle (kit) dans `.github/skills/` | — |
| Glisser-déposer | dnd-kit (core / sortable / utilities) | 6.3.1 / 8.0.0 / 3.2.2 |
| Tableaux | TanStack Table | 8.20.6 |
| Graphiques | Recharts | 2.13.3 |
| Gantt, calendrier, carte de chaleur | Composants maison (DOM + SVG) dans `src/core/ui` ou le module | — |
| État, annuler / rétablir | Zustand + Immer | 4.5.7 / 10.1.3 |
| Validation | Zod 4 (mise à jour de sécurité, GHSA-mrhx-c7xc-m3w5) | 4.6.7 |
| Dates | date-fns + `src/core/calendar/holidays.ts` (fériés français, testé) | 3.6.0 |
| Excel (lecture + écriture) | ExcelJS | 4.4.0 |
| Compression des sauvegardes | fflate | 0.8.2 |
| Recherche Ctrl+K | MiniSearch | 7.1.3 |
| Éditeur JSON (administration) | vanilla-jsoneditor | 2.3.3 |
| Frontières entre modules | dependency-cruiser | 16.10.4 |
| Tests | Vitest + jsdom ; Playwright (E2E en `file://`) | 2.1.9 / 25.0.1 ; 1.48.2 |

Toutes ces bibliothèques ont été vérifiées ensemble dans un build mono-fichier ouvert en `file://` (environ 3,75 Mo avec le socle précodé, budget 4,5 Mo). Une bibliothèque ajoutée doit fonctionner sans chargement de fichier ni worker par URL.

## Ajouts selon la variante (installés par `tools/appliquer-variante.mjs`)

| Variante | Ajouts | Versions |
|---|---|---|
| V1 · Local | File System Access API + IndexedDB, WebCrypto PBKDF2 (natifs) | — |
| V2 · Serveur interne | Fastify + @fastify/static, better-sqlite3, tsx (exécution TypeScript côté serveur) | 5.12.8 / 10.1.10, 13.0.3, 4.23.15 |
| V3 · Cloud Supabase | @supabase/supabase-js ; PostgreSQL et Auth côté Supabase (Realtime, Edge Functions possibles) ; déploiement : CLI Supabase, Vercel ou Netlify à versions épinglées | 2.119.0 |
