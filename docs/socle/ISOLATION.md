# Isolation de l'agent

Un agent qui écrit du code et lance des tests exécute ce code avec **vos droits** : un test peut lire un fichier, appeler Internet ou supprimer. Les listes blanches et le verrou des garde-fous limitent les actions évidentes et rendent les écarts visibles ; seule l'**isolation** empêche vraiment un code fautif ou manipulé d'atteindre vos fichiers et le réseau.

## Niveaux de protection

| Niveau | Protège contre | Mise en place |
|---|---|---|
| 1. Listes blanches (`.vscode/settings.json`, `.claude/settings.json`) | Commandes dangereuses lancées directement (suppression, réseau, `git push`, contournement des contrôles) | Fourni, actif |
| 2. Verrou des garde-fous (`garde-fous.lock.json`) et CI stricte | Affaiblissement des contrôles et des règles de l'agent | Fourni, actif |
| 3. CSP du fichier livré (`tools/csp.mjs`) | Exécution de scripts injectés et fuite réseau **dans l'application livrée** | Fourni, actif |
| 4. **Conteneur** (`.devcontainer/`) | Accès du code de l'agent à vos fichiers personnels, clés, autres projets | Ouvrir le projet dans le conteneur (ci-dessous) |
| 5. **Pare-feu du conteneur** (`ACTIVER_PARE_FEU=1`) | Envoi de données vers un site quelconque pendant la construction | Variable d'environnement sur le poste |
| Alternative : agent Copilot dans le cloud | Tout le poste (l'agent travaille sur une machine GitHub jetable) | Confier une tâche à l'agent cloud ; `copilot-setup-steps.yml` prépare son environnement |

## Utiliser le conteneur

1. Installer un moteur de conteneurs : Docker Desktop (licence payante pour les grandes entreprises), ou **Rancher Desktop** / **Podman Desktop** (gratuits). À valider avec votre DSI.
2. Dans VS Code : extension **Dev Containers**, puis commande « Dev Containers : Rouvrir dans le conteneur ». Ou ouvrir le dépôt dans **GitHub Codespaces**.
3. Au premier démarrage : construction de l'image, `npm ci`, installation de Chromium (quelques minutes, une seule fois).
4. Travailler comme d'habitude : le chat Copilot, les commandes et les tests tournent dans le conteneur, qui ne voit que le dossier du projet.

## Activer le pare-feu sortant

Sur le poste, avant d'ouvrir le conteneur : `ACTIVER_PARE_FEU=1` (et `PROXY_AUTORISE=hôte:port` si l'entreprise impose un proxy). Le script `.devcontainer/pare-feu.sh` n'autorise que : registre npm, téléchargement de Chromium, GitHub, GitHub Copilot, Claude, VS Code. Il vérifie au démarrage qu'un site quelconque est injoignable.

## Limites à connaître

- Le conteneur voit et peut modifier le dossier du projet et son historique Git : le verrou des garde-fous, la CI stricte et la protection de branche restent nécessaires.
- Dev Containers transmet par défaut vos identifiants Git au conteneur : un `git push` reste possible (il demande toujours confirmation dans les listes blanches).
- Pare-feu : les adresses des services changent ; si un service ne répond plus, redémarrer le conteneur (les adresses sont relues au démarrage) ou ajouter le domaine dans `pare-feu.sh` (fichier verrouillé : demande et validation). Les adresses exactes de Copilot peuvent évoluer ou différer derrière un proxy d'entreprise.
- Ni le conteneur ni le pare-feu n'ont été testés sur votre poste : à valider lors du premier usage.
