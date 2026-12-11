# S06 · Comptes et connexion vérifiés par le serveur (socle précodé : vérifier et adapter)

**Lot** : 0 · Socle · **Variante** : V2 · Serveur interne, socle précodé

## Objectif

Prendre en main la connexion : le serveur vérifie le mot de passe (empreintes PBKDF2 de `_admin/users.json`), ouvre une session de 12 h et contrôle les droits à chaque requête (`server/droits.ts`).

Le code est **déjà écrit et testé** (socle repris de l'application Pilote, rendu générique, branché sur la variante). La tâche consiste à le vérifier, puis à l'adapter au métier décidé au cadrage. Ne pas le réécrire.

## À lire avant de commencer

- docs/socle/STOCKAGE_SECURITE.md

## À vérifier

- [ ] Premier administrateur créé depuis le navigateur pendant l’installation ; compte de secours
- [ ] Un compte non administrateur ne peut changer que sa propre fiche ; un lecteur ne peut pas écrire ; un compte désactivé perd l’accès
- [ ] 5 échecs de connexion → 30 s d’attente (réponse 429)
- [ ] `npm run check` vert (dont `npm run deps`)

## À adapter au cadrage

- [ ] Règles de droits propres au métier, si le cadrage en demande au-delà des rôles par projet : les ajouter dans `server/droits.ts` avec leurs tests
- [ ] SSO Microsoft Entra ID : seulement si le cadrage le demande (nouvelle tâche, à valider)

## Fin de tâche

Cocher S06 dans `plan/PROGRESS.md` (préciser « précodé, vérifié » et les adaptations faites), commit `S06: Comptes et connexion vérifiés par le serveur (vérifié, adapté)`, tâche suivante.
