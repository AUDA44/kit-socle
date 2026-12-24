# Déploiement à la demande — V2 · Serveur interne

Activé si le cadrage l'a choisi (D5), choix rappelé et confirmé à la livraison (S10). **Toujours lancé par un humain** : depuis le poste (`npm run deployer`) et/ou par le bouton GitHub « Déployer ».

## Organisation sur la machine

```
<racine>/application/   version en service (lancée par le service « application »)
<racine>/donnees/       base SQLite et ses sauvegardes : jamais touchées par un déploiement
<racine>/versions/      versions précédentes (les 5 plus récentes)
<racine>/arrivee/       paquets reçus, en attente d'installation
```

Installation du service, une fois, par l'administrateur de la machine : `deploiement/application.service` (Linux, systemd) ou `deploiement/installer-service-windows.ps1` (Windows, NSSM).

## Ce que fait `npm run deployer`

| # | Étape |
|---|---|
| 1 | Refuse si des modifications ne sont pas commitées ; contrôles complets (`check:lot -- --forcer`) |
| 2 | Plan affiché, confirmation « oui » |
| 3 | Paquet `livraison/serveur-<date>-<commit>.tar.gz` (application construite, serveur, scripts) |
| 4 | Dépôt dans `<racine>/arrivee/` (SSH ou partage réseau) |
| 5 | Sur la machine, `deploiement/serveur.sh` (ou `serveur.ps1`) : installe les dépendances **avant** de toucher à la version en service, échange les dossiers, redémarre le service ; en cas d'échec, remet l'ancienne version |
| 6 | Vérifie `/api/sante` (si `DEPLOIEMENT_URL`) ; note le déploiement dans `livraison/deploiements.log` |

Le serveur sauvegarde sa base à chaque démarrage : un déploiement produit donc une sauvegarde.

## Configuration (`.env.local` du poste, ou variables et secrets GitHub)

| Mode | Variables |
|---|---|
| `ssh` (serveur Linux) | `DEPLOIEMENT_MODE=ssh`, `DEPLOIEMENT_SSH=application@serveur`, `DEPLOIEMENT_RACINE=/opt/application` ; clé SSH dédiée ; redémarrage sans mot de passe (voir `application.service`) |
| `dossier` (Windows) | `DEPLOIEMENT_MODE=dossier`, `DEPLOIEMENT_RACINE=\\serveur\application`, `DEPLOIEMENT_COMMANDE` (commande qui lance le script sur la machine ; `{action}`, `{racine}`, `{version}` et `{scripts}` — dossier des scripts relatif à la racine — sont remplacés), par exemple `powershell -Command "Invoke-Command -ComputerName serveur -ScriptBlock { & 'D:\application\{scripts}\serveur.ps1' -Action {action} -Racine 'D:\application' -Version '{version}' }"` |
| Les deux | `DEPLOIEMENT_URL=http://serveur:3000` (facultative, vérification finale) |

## Commandes

| Commande | Effet |
|---|---|
| `npm run deployer -- --essai` | Plan à blanc (permis à l'agent) |
| `npm run deployer` | Déploiement après confirmation |
| `npm run deployer -- --retour` | Remet la version précédente et redémarre |

## Bouton GitHub (choix C ou D)

Seulement si GitHub peut joindre le serveur en SSH (souvent impossible sur un réseau d'entreprise : préférer alors le poste). `deploiement/github/deployer.yml` copié dans `.github/workflows/` (validation des garde-fous par l'utilisateur). Lancement manuel, saisie « DEPLOYER », environnement « production » avec relecteur requis ; jamais déclenché par un commit.

Depuis une conversation (Claude Code, claude.ai) : sur votre demande « déploie », l'agent lance `npm run deployer:github`, qui refuse si l'environnement « production » n'exige pas l'approbation d'un relecteur, puis déclenche ce bouton ; GitHub attend votre approbation (Actions › Déployer › Review deployments) avant toute mise en ligne.

