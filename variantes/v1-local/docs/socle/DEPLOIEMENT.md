# Déploiement à la demande — V1 · Local

Activé si le cadrage l'a choisi (D5), choix rappelé et confirmé à la livraison (S10). **Toujours lancé par un humain.**

## Ce que fait `npm run deployer`

| # | Étape |
|---|---|
| 1 | Refuse si des modifications ne sont pas commitées (la version déployée est tracée par son commit) |
| 2 | Contrôles complets (`npm run check:lot -- --forcer`) : au moindre échec, rien n'est déployé |
| 3 | Affiche le plan et demande « oui » |
| 4 | Garde la version en place dans `<dossier>/_versions-application/` (les 10 plus récentes) |
| 5 | Copie le nouveau fichier dans le dossier partagé (copie à côté puis renommage : les postes ouverts ne voient jamais un fichier à moitié copié) |
| 6 | Note le déploiement dans `livraison/deploiements.log` |

## Configuration

`.env.local` (jamais commité) : `DEPLOIEMENT_DOSSIER=\\serveur\partage\Application` (dossier où l'équipe ouvre le fichier).

## Commandes

| Commande | Effet |
|---|---|
| `npm run deployer -- --essai` | Plan à blanc, rien n'est modifié (permis à l'agent) |
| `npm run deployer` | Déploiement après confirmation |
| `npm run deployer -- --retour` | Remet la version précédente (l'actuelle est gardée de côté) |

Les utilisateurs rechargent la page (F5) pour prendre la nouvelle version. Les données ne sont jamais touchées.

Bouton GitHub : non proposé en V1 (GitHub n'atteint pas le dossier partagé de l'entreprise).
