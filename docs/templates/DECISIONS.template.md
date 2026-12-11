# Décisions

| # | Sujet | Décision |
|---|---|---|
| D01 | Socle | Variante <V1 · Local / V2 · Serveur interne / V3 · Cloud Supabase> (docs/socle/VARIANTES.md), raisons : <…> ; monolithe modulaire (docs/socle/ARCHITECTURE.md) |
| M | Modèles des agents | <recommandations / personnalisés : Cadreur …, Constructeur …, Expert …, Designer …, Relecteur …> (config/modeles.json, `npm run modeles`) ; outil : <GitHub Copilot / Claude Code / claude.ai> |
| D02 | Mode de construction | <A autonome / B pause et compte rendu à la fin de chaque lot> ; construction <séquentielle / parallèle, n Constructeurs (Claude Code ou claude.ai)> |
| D03 | Apparence | <charte par défaut / accent #…, logo, thème sombre> |
| D04 | Langue | <français> |
| D05 | Espaces | <un / plusieurs, nom de l'espace> |
| D07 | Sobriété | <A standard / B mode sobre par défaut> ; budgets par écran <domMax, requetesMax, poidsMo> ; modules retirés ou reportés : <…> |
| D08 | Rapport qualité intégré | <A non / B oui : écran Administration › Qualité (module optionnel `qualite`)> |
| … | … | décisions issues du tour 3 |

## Ajouts de l'agent
_Une ligne par choix fait pendant la construction : date, tâche, décision, raison._
