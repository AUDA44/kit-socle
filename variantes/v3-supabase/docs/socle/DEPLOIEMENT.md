# Déploiement à la demande — V3 · Supabase

Activé si le cadrage l'a choisi (D5), choix rappelé et confirmé à la livraison (S10). **Toujours lancé par un humain** : depuis le poste (`npm run deployer`) et/ou par le bouton GitHub « Déployer ».

## Ce que fait le déploiement

| # | Étape |
|---|---|
| 1 | Refuse si des modifications ne sont pas commitées ; contrôles complets (`check:lot -- --forcer`, sur une construction sans configuration) |
| 2 | Tests SQL de la migration (`npm run supabase:tester`) si PostgreSQL est disponible ; toujours lancés par le bouton GitHub |
| 3 | Plan affiché, confirmation |
| 4 | Construction de l'application avec la configuration Supabase (clé publique seulement) ; copie gardée dans `livraison/sites/` |
| 5 | Migrations appliquées à la base (CLI Supabase, version épinglée, `db push`) ; en cas d'échec, le site n'est pas mis en ligne |
| 6 | Mise en ligne du site chez l'hébergeur (Vercel ou Netlify, CLI à version épinglée) ; journal `livraison/deploiements.log` |

## Configuration (`.env.local` du poste, ou variables et secrets GitHub)

| Usage | Variables |
|---|---|
| Base | `SUPABASE_ACCESS_TOKEN` (jeton personnel), `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` |
| Application | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DOMAINE_COMPTES` |
| Hébergeur | `DEPLOIEMENT_HEBERGEUR` = `vercel` (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`) / `netlify` (`NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID`) / `aucun` (base seulement) |

Jamais de clé `service_role`, ni dans le dépôt, ni dans le fichier livré.

## Commandes

| Commande | Effet |
|---|---|
| `npm run deployer -- --essai` | Plan à blanc (permis à l'agent) |
| `npm run deployer` | Déploiement après confirmation |
| `npm run deployer -- --retour` | Remet en ligne le site précédent gardé sur ce poste ; **la base n'est pas ramenée en arrière** (écrire une migration corrective) |

## Bouton GitHub (choix C ou D)

`deploiement/github/deployer.yml` copié dans `.github/workflows/` (validation des garde-fous par l'utilisateur). Lancement manuel, saisie « DEPLOYER », environnement « production » avec relecteur requis ; jamais déclenché par un commit. Les tests SQL tournent sur un PostgreSQL 16 fourni par GitHub. Retour arrière : relancer le bouton sur la version voulue (étiquette ou commit).

Depuis une conversation (Claude Code, claude.ai) : sur votre demande « déploie », l'agent lance `npm run deployer:github`, qui refuse si l'environnement « production » n'exige pas l'approbation d'un relecteur, puis déclenche ce bouton ; GitHub attend votre approbation (Actions › Déployer › Review deployments) avant toute mise en ligne.

