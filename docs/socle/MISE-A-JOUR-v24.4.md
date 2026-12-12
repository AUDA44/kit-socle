# Mise à jour vers la v24.4 — valider les garde-fous sans terminal

Retour du terrain : la validation des garde-fous (terminal, commande, code à 4 chiffres) était le dernier geste humain bloquant à chaque mise à jour. Des dizaines de demandes attendaient, et la CI restait rouge. La v24.4 ajoute deux voies sans terminal. Le principe ne change pas : un humain approuve, jamais l'agent.

## Les trois voies

| Voie | Où | Geste de l'utilisateur | Ce qui garantit que c'est lui |
|---|---|---|---|
| **Phrase dans le chat** | Claude Code, claude.ai | Envoyer ce seul message : « je valide les garde-fous CODE : motif ». CODE est le code à 6 caractères affiché par le résumé | Un hook `UserPromptSubmit` (`tools/garde-validation.mjs`) lit le message avant l'agent. Il exige le bon code : celui-ci désigne l'état exact que l'utilisateur a lu. Si un fichier change entre le résumé et la phrase, le code ne correspond plus. Le hook crée alors un ticket à usage unique (`.claude/validation-garde-fous.json`, jamais versionné), valable 30 minutes. `npm run garde-fous:confirmer` exige ce ticket |
| **Demande de fusion GitHub** | Tout outil, téléphone compris | Fusionner la demande « Garde-fous : motif » | Le workflow « Valider les garde-fous » (`npm run garde-fous:github`, ou le bouton « Run workflow ») calcule la nouvelle référence sur une branche `garde-fous/<run>`. Rien n'arrive sur `main` sans la fusion par l'utilisateur. `garde-fous.mjs --valider-ci` est refusé hors de ce workflow lancé à la main sur `main` |
| **Terminal** (inchangé) | PC, Codespace | `npm run garde-fous:valider "motif"` et le code à recopier | Le terminal interactif |

La phrase est refusée si elle n'est pas seule dans le message, si le code est faux, ou si le motif ressemble à un refus ou à une condition (« pas encore », « après ta relecture », « sauf… », question).

Avant toute validation, l'agent montre le résumé : `npm run garde-fous:resume`. Il compte les demandes et les classe :
- identiques à la version du kit installée (`.kit/manifeste.json`, empreinte du zip affichée) ;
- différentes du kit, avec le diff ;
- sensibles, à part : réglages de l'agent, outils des garde-fous, workflows, `package.json#scripts` et `#overrides`.

Le même tableau sert de résumé au workflow GitHub.

Le kit de référence est préparé par l'outil de mise à jour **tel qu'il était à la dernière validation**. `tools/code-valide.mjs` le reprend dans l'historique git, au commit de la référence, et vérifie son empreinte. Un outil en attente de validation ne peut donc pas fausser la comparaison.

**Pourquoi pas une approbation d'environnement GitHub ?** Sur un dépôt privé, les relecteurs obligatoires d'un environnement demandent GitHub Enterprise (Free, Pro et Team : dépôts publics seulement). La fusion d'une demande, elle, est possible sur tous les forfaits.

## Ce que l'agent ne peut pas faire par des commandes ordinaires

- **Déclencher la validation.** Toute commande qui cite le hook ou le ticket est bloquée (`garde-claude.mjs`, règle `deny`). Le hook exige l'entrée que seul Claude Code fournit (événement `UserPromptSubmit`, journal de la conversation hors du projet). Une tâche programmée, un message à une autre session ou une commande qui contient la phrase sont bloqués.
- **Écrire un garde-fou par le terminal.** Redirections, `sed -i`, `tee`, `cp`, `mv`, `ln`, `dd`, `unzip`, `tar`, `git checkout <ref> <chemin>`, `git mv` vers `.claude/`, `.kit/`, `.git/`, `tools/`, `scripts/` ou le verrou sont bloqués. Le contrôle suit le dossier courant (`cd`) et les liens symboliques ; il bloque aussi les chemins non littéraux (`$VAR`, jokers). Sont également bloqués : le code en ligne (`node -e`, `python -c`, entrée standard), un script désigné par un joker, `xargs` ou `find -exec` qui écrivent, `awk -i`, `patch`, le chargement de variables d'un fichier (`source`, `set -a`) et les variables `GITHUB_*`, `GARDE_FOUS_*`.
- **Lancer la validation à sa place.** `--valider`, `--valider-ci` et `garde-fous:valider` sont bloqués. `garde-fous:confirmer` est sans effet sans ticket.
- **Valider un écart non déclaré.** Les voies chat et GitHub ne valident que les demandes inscrites dans `plan/GARDE-FOUS.md`, sans code de contournement.
- **Fusionner une demande.** Sont bloqués : `gh pr merge`, `gh pr checkout`, toute écriture par l'API GitHub, la fusion depuis une référence distante, un SHA ou `FETCH_HEAD`, une branche forcée, un commit détaché, `stash pop`, `cherry-pick`, `apply` et la plomberie git.
- **Valider des outils de validation modifiés.** Les voies chat et GitHub refusent un fichier de la chaîne de validation (outils des garde-fous, outil de mise à jour, `.claude/settings.json`, workflow de validation) s'il diffère à la fois du code validé et du kit installé. Un tel écart se valide au terminal.

Côté GitHub, la nouvelle référence est calculée dans un job sans droit d'écriture. Le job qui écrit (branche et demande de fusion) ne lance aucun code du dépôt.

**Barrière la plus solide, si votre forfait GitHub le permet** : protéger la branche `main` (Settings › Branches, ou Rules : « Require a pull request before merging »). Pour un dépôt privé, il faut GitHub Pro, Team ou Enterprise. Toute validation passe alors par une demande de fusion, quoi que fasse l'agent.

**Limites assumées** :
- **Liste d'interdits.** Le garde de l'agent (`garde-claude.mjs`) bloque des formes de commandes connues. Deux relectures indépendantes ont permis d'en ajouter beaucoup, mais une liste d'interdits n'est jamais complète. La demande d'accord de Claude Code (commandes hors de la liste `allow`) reste une barrière : ne l'accordez pas à une commande que vous ne comprenez pas. Une liste blanche est envisagée pour une version ultérieure.
- **Code arbitraire.** Ces barrières tiennent contre un agent qui dérape avec des commandes ordinaires. Elles ne tiennent pas contre un agent qui écrirait puis lancerait délibérément un programme de contournement. C'est la même limite que pour le déploiement. La CI (garde-fous stricts à chaque envoi) et l'historique (phrase citée dans le commit, auteur de la fusion) gardent la trace.
- **Zip de référence.** Un zip de kit fabriqué de toutes pièces n'est pas détecté. Le résumé affiche son empreinte.
- **Claude Code sous Windows sans Git Bash.** Les hooks peuvent ne pas trouver `$CLAUDE_PROJECT_DIR`. Dans ce cas, utiliser la voie GitHub ou le terminal.

## Amorçage (une seule fois)

Les fichiers de la v24.4 (le hook, le workflow, les outils) arrivent eux-mêmes comme demandes en attente. L'application ne possède pas encore le code de validation sans terminal.

- **Pour cette première validation seulement**, le résumé est produit par les outils arrivés avec la mise à jour. Il le signale par un bandeau ⚠️ « Amorçage ». L'outil de mise à jour qui prépare le kit de référence reste celui de la dernière validation.
- **Les validations suivantes** utilisent uniquement du code validé.
- **Le hook** est actif à la session Claude Code suivante (relecture de `.claude/settings.json`).
- **Un outil des garde-fous qui diffère du kit** se valide une dernière fois au terminal.

## Aussi dans cette version

`npm run kit:mettre-a-jour` compare maintenant les versions forcées (`overrides`), en plus des dépendances, avant de décider d'un `npm install`. Lors de la v24.2 → v24.3, il annonçait « Dépendances inchangées » alors que `uuid` et `qs` changeaient, et `npm ls` les montrait « invalid ».

## À faire à la mise à jour (v24.4)

1. **Chat** (Claude Code, claude.ai) : ouvrir une nouvelle session et demander le résumé (`npm run garde-fous:resume`). Envoyer ensuite le seul message « je valide les garde-fous CODE : Mise à jour du kit v24.3 → v24.4 », avec le code affiché.
2. **Ou GitHub** : demander « lance la validation sur GitHub » (l'agent lance `npm run garde-fous:github`). Si le lien de la demande s'affiche, l'ouvrir, puis fusionner depuis l'appli GitHub ou le site. Il n'est pas conseillé de cocher « Allow GitHub Actions to create and approve pull requests » : ce réglage permet à tout workflow d'approuver une demande.
3. **Ou terminal**, comme avant.
4. Le push de la fusion (ou du commit de validation) relance la CI « Qualité ».
