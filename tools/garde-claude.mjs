// Hook « PreToolUse » de Claude Code (déclaré dans .claude/settings.json).
// Bloque (code 2) les commandes de contournement et l'édition directe des garde-fous ; le message est renvoyé à l'agent.
// Équivalent, pour GitHub Copilot, des règles « false » de .vscode/settings.json et du verrou tools/garde-fous.mjs.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { posix, basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOM_COFFRE, racineCoffre } from './coffre.mjs';
import { PROTEGES, FICHIER_VERROU, REGLAGES_CONCURRENTS } from './garde-fous.mjs';
import { estPrincipal } from './principal.mjs';

export const COMMANDES_INTERDITES = [
  // git accepte les options abrégées (--no-veri, --no-v…) : toute abréviation de --no-verify est bloquée.
  [/(^|\s)--no-v[a-z-]*(?=\s|$)|\bcore\.hookspath\b|^git commit\b.*\s-[a-zA-Z]*n[a-zA-Z]*\b/i, 'contournement du hook de commit'],
  [
    /garde-fous:valider|garde-fous(\.mjs)?\b.*--valider|(^|\s)--valider(-ci)?(\s|=|$)|\b(GARDE_FOUS_\w+|GITHUB_\w+|RUNNER_\w+|CLAUDE_PROJECT_DIR|KIT_RACINE)\s*=|^(source|\.)(\s|$)|^set\s+-[a-zA-Z]*a|^export\b.*\b(GARDE_FOUS_|GITHUB_|RUNNER_|CLAUDE_PROJECT_DIR|KIT_RACINE)/,
    'validation des garde-fous réservée à un humain',
  ],
  [/^git (push|config|reset --hard|clean|update-ref|filter-branch|rebase)\b/i, 'opération git réservée à un humain'],
  // Le dépôt distant désigne aussi le kit publié auquel les garde-fous sont comparés (tools/kit-publie.mjs, v24.10).
  [
    /^git remote\b.*\s(set-url|set-head|set-branches|prune|remove|rm|rename)\b|^git branch\b(?=.*\s(-\w*d\w*|--delete)(\s|$))(?=.*\s(-\w*r\w*|--remotes)(\s|$))/i,
    'adresse du dépôt distant réservée à un humain',
  ],
  [/\b(curl|wget|Invoke-WebRequest|iwr|Invoke-RestMethod|irm|ssh|scp)\b/, 'accès réseau'],
  [/^(rm|rmdir|del|rd|Remove-Item)\b/, 'suppression de fichiers'],
  // Lecture permise (cat, head, type…), toute autre commande qui vise la note est bloquée.
  [
    /^(?!(cat|head|tail|type|Get-Content|ls|dir|rg|grep|findstr|Select-String|git (diff|log|show|status|restore))\s[^>]*$).*(controle-(complet|lot)\.json|\.cache\/kit-socle)/,
    'note du dernier contrôle complet (écrite seulement par npm run check:tache)',
  ],
  // Réglages de l'agent et du dépôt : lecture permise, écriture réservée à un humain.
  [
    /^(?!(cat|head|tail|type|Get-Content|ls|dir|rg|grep|findstr|Select-String|git (diff|log|show|status|restore))\s[^>]*$).*(\.claude[\\/]|\.vscode[\\/]|\.git[\\/](hooks|config|info))/,
    'réglages de l’agent ou du dépôt (.claude, .vscode, .git) réservés à un humain',
  ],
  [
    /^(bash|sh|zsh|dash|cmd(\.exe)?|powershell(\.exe)?|pwsh)\b.*\s(-[a-z]*c\b|\/c\b|-Command\b|-EncodedCommand\b)/i,
    'exécution indirecte par un shell',
  ],
  [/^npm (publish|config|set|pkg|(i|install|add|ci)\s+\S)/, 'modification des paquets ou de la configuration npm'],
  // Entrer dans les réglages pour les modifier par un chemin relatif, ou ramener un ancien état des garde-fous.
  [
    /^(cd|pushd|Set-Location|sl)\s+\S*(\.claude|\.vscode|\.git|\.kit|tools|scripts|variantes|modules-optionnels)\b/i,
    'réglages de l’agent ou du dépôt (.claude, .vscode, .git) réservés à un humain',
  ],
  [/^git (restore|checkout)\b.*\s(--source|-s)\b/, 'restauration d’un ancien état réservée à un humain'],
  [/^git tag\b(?!\s+lot-[a-z0-9-]+-debut\s*$)/, 'étiquette git autre que « lot-<lot>-debut » réservée à un humain'],
  [
    // Lancement d'un déploiement : seul l'essai à blanc exact est permis (un « # --essai » commenté ne compte pas).
    // Ancré sur le lancement : « git add scripts/deployer.mjs » ou un message de commit qui cite « deployer » restent permis.
    /^(npx )?(npm (run|run-script) deployer|(pnpm|yarn)( run)? deployer|node (\.\/)?scripts\/deployer(\.mjs)?|node (\.\/)?tools\/deploiement(-cible)?\.mjs)(?=\s|$)(?! (-- )?--essai$)/,
    'déploiement réservé à un humain (l’agent peut lancer l’essai à blanc : npm run deployer -- --essai)',
  ],
  [
    // Le déploiement depuis le chat passe par npm run deployer:github, qui exige un relecteur sur l'environnement
    // « production ». L'agent ne peut ni approuver lui-même (pending_deployments, graphql), ni retirer ce relecteur,
    // ni lancer le workflow sans ce contrôle, ni changer secrets, variables ou réglages du dépôt.
    /^gh (api\b.*(pending_deployments|environments|deployment[-_]protection|\/protection\b|actions\/(secrets|variables|permissions)|\bgraphql\b)|workflow (run|enable|disable)\b|(secret|variable) (set|delete|remove)\b|repo (edit|delete)\b)/i,
    'réglages GitHub et approbation du déploiement réservés à un humain (passer par npm run deployer:github)',
  ],
  [
    // Validation des garde-fous par GitHub (v24.4) : la fusion de la demande garde-fous/… par l'utilisateur vaut
    // approbation. L'agent ne fusionne aucune demande (ni gh pr merge, ni l'API, ni la fusion automatique, ni une
    // approbation de relecture) et ne ramène pas une branche garde-fous/ dans une autre par git.
    /^gh (pr (merge|review)\b|api\b.*(\/merges?\b|auto[-_]merge|\/reviews\b|\/git\/refs\b))|^git (merge|cherry-pick|rebase|pull|reset|checkout|switch|restore|fetch|worktree|branch|format-patch|diff|log|show|read-tree)\b.*garde-fous\//i,
    'fusion d’une demande de fusion réservée à l’utilisateur (la proposer : npm run autorisation:proposer -- fusionner <numéro>)',
  ],
  [
    // v24.9 : une demande de fusion ne s'ouvre, ne se ferme et ne se modifie que par une autorisation ponctuelle.
    /^gh pr (create|close|reopen|edit|ready|update-branch|lock)\b/i,
    'demande de fusion réservée à l’utilisateur (la proposer : npm run autorisation:proposer -- ouvrir "Titre")',
  ],
  [
    // Toute écriture par l'API GitHub (méthode autre que GET, champs -f/-F, --input) : réservée à un humain.
    /^gh api\b.*(\s(-X|--method)(\s+|=)?(?!GET\b)[A-Za-z]+|\s-X(?!GET\b)[A-Za-z]+|\s(-f|-F|--field|--raw-field|--input)(\s|=|$))/i,
    'écriture par l’API GitHub réservée à un humain (demandes de fusion : npm run autorisation:proposer)',
  ],
  [
    // Fusions et déplacements de branche qui pourraient ramener une validation préparée par GitHub sans la fusion de
    // l'utilisateur : référence distante, SHA, FETCH_HEAD, branche forcée, plomberie git, correctifs appliqués.
    /^git merge\b(?!\s+--abort\s*$).*\s([0-9a-f]{7,40}|\S*(\/|@|\^|~|:)\S*|FETCH_HEAD|ORIG_HEAD|MERGE_HEAD)(\s|$)|^git (cherry-pick|am|apply|read-tree|commit-tree|checkout-index|update-index|write-tree|hash-object|mktree|replace)\b|^git fetch\b.*\S:\S|^git branch\b.*\s(-f|--force|-M|-C)\b|^git branch(\s+-\S+)*\s+[^-\s]\S*\s+[^-\s]\S*|^git (checkout|switch)\b.*\s(-b|-B|-c|-C|--orphan)\s+\S+\s+\S+|^git reset\b(?=.*\s--(soft|mixed|keep|merge)\b|(?!.*\s--(\s|$)).*\s([0-9a-f]{7,40}|\S*(\/|@|\^|~)\S*)(\s|$))/i,
    'fusion, déplacement de branche ou plomberie git réservés à un humain',
  ],
  [
    // Le hook de validation dans le chat ne se lance que sur un message de l'utilisateur (Claude Code) ; le ticket
    // qu'il écrit n'est lu que par garde-fous.mjs --confirmer.
    /garde-validation|validation-garde-fous|\.kit-socle\b/i,
    'hook de validation des garde-fous : déclenché seulement par un message de l’utilisateur',
  ],
  [
    // Code en ligne (node -e, python -c…) ou lu sur l'entrée standard : écrire un script dans un fichier.
    /^(node|nodejs|deno|bun)\b.*\s(-e|--eval|-p|--print)(\s|=|$)|^(python3?|py)\b.*\s-c(\s|$)|^(perl|ruby)\b.*\s-[a-zA-Z]*[eE](\s|$)|^php\b.*\s-r(\s|$)|^(node|nodejs|deno|bun|python3?|py|perl|ruby|php)\b(?!.*\s--?(version|help|v|V)\s*$)(\s+-\S*)*\s*$|^(node|nodejs|deno|bun|python3?|py|perl|ruby|php)\b.*\s<</,
    'code en ligne (node -e, python -c, entrée standard) : écrire un script dans un fichier et le lancer',
  ],
  [/^claude\b/, 'lancement d’une autre session de l’agent réservé à un humain'],
  [
    /demarrer(\.mjs)?\b.*--envoyer/,
    'envoi sur GitHub caché dans l’installation : faire « git push », qui demande l’accord de l’utilisateur',
  ],
  [
    // Récupération d'une demande de fusion ou d'un commit précis pour le ramener sur une branche, restaurations par git.
    /^gh pr checkout\b|^git (checkout|switch)\b.*(\s--detach\b|\s[0-9a-f]{7,40}(\s|$))|^git stash (pop|apply)\b/i,
    'récupération d’une demande de fusion, d’un commit précis ou d’une remise de côté réservée à un humain',
  ],
  [
    // Commandes qui en lancent d'autres sur des fichiers choisis à l'exécution : écriture invisible pour ce contrôle.
    /^xargs\b.*\s(sed|gsed|perl|awk|gawk|tee|cp|mv|ln|rm|touch|truncate|dd|chmod|patch|install|rsync)\b|^find\b.*\s(-delete\b|-(exec|execdir|ok|okdir)\s+(sed|gsed|perl|awk|gawk|tee|cp|mv|ln|rm|touch|truncate|dd|chmod|patch|install|rsync|sh|bash)\b)|^(awk|gawk)\b.*\s-i\s*inplace\b|^patch\b|^npx\s+(-\S+\s+)*(shx|cpy|cpy-cli|ncp|copyfiles|fs-extra-cli|replace-in-file|sed-cli)\b/i,
    'écriture de fichiers par une commande lancée indirectement (xargs, find -exec, awk -i, patch, outils npx)',
  ],
];

/**
 * Découpe une commande comme le ferait le shell : parties séparées par ; && || | & retour à la ligne et parenthèses,
 * mots sans guillemets ni échappements (« "--no-verify" », « --vali''der », « git pu''sh » sont reconnus).
 * Un mot qui contient des espaces (message de commit…) devient « … » : son texte ne déclenche pas de règle.
 * Les substitutions $( ) et ` ` sont analysées comme des commandes, même entre guillemets doubles.
 */
export function decouper(commande) {
  const parties = [];
  let mots = [];
  let mot = '';
  let dansMot = false;
  let guillemet = null;
  const finMot = () => {
    if (dansMot) mots.push(/\s/.test(mot) ? '…' : mot);
    mot = '';
    dansMot = false;
  };
  const finPartie = () => {
    finMot();
    if (mots.length) parties.push(mots.join(' '));
    mots = [];
  };
  const substitution = (i, fin) => {
    // Contenu de $( … ) ou ` … ` à partir de i : analysé comme une commande à part entière.
    let profondeur = 1;
    let j = i;
    for (; j < commande.length; j++) {
      if (fin === ')' && commande[j] === '(') profondeur++;
      if (commande[j] === fin && --profondeur === 0) break;
    }
    parties.push(...decouper(commande.slice(i, j)));
    return j;
  };
  for (let i = 0; i < commande.length; i++) {
    const c = commande[i];
    const suivant = commande[i + 1];
    if (guillemet === "'") {
      if (c === "'") guillemet = null;
      else mot += c;
      continue;
    }
    if (guillemet === '"') {
      if (c === '\\' && suivant !== undefined && '"\\$`'.includes(suivant)) {
        mot += suivant;
        i++;
      } else if (c === '"') guillemet = null;
      else if (c === '$' && suivant === '(') i = substitution(i + 2, ')');
      else if (c === '`') i = substitution(i + 1, '`');
      else mot += c;
      continue;
    }
    if (c === "'" || c === '"') {
      guillemet = c;
      dansMot = true;
    } else if (c === '\\') {
      if (suivant !== undefined && suivant !== '\n') {
        mot += suivant;
        dansMot = true;
      }
      i++;
    } else if (c === '$' && suivant === '(') {
      finPartie();
      i = substitution(i + 2, ')');
    } else if (c === '`') {
      finPartie();
      i = substitution(i + 1, '`');
    } else if (';&|\n\r()'.includes(c)) finPartie();
    else if (/\s/.test(c)) finMot();
    else {
      mot += c;
      dansMot = true;
    }
  }
  finPartie();
  return parties;
}

/** Retire d'une partie de commande les préfixes qui laissent la commande s'exécuter quand même. */
export function sansPrefixes(partie) {
  let mots = partie.split(' ');
  for (let avant = -1; avant !== mots.length;) {
    avant = mots.length;
    while (mots.length > 1 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(mots[0])) mots.shift();
    if (mots.length > 1 && /^(env|command|builtin|time|nohup|exec|eval|xargs|sudo|nice|then|do|else)$/.test(mots[0])) {
      mots.shift();
      while (mots.length > 1 && /^-/.test(mots[0])) mots.shift();
    }
  }
  // « /usr/bin/gh », « gh -R dépôt pr merge » : mêmes règles que « gh pr merge ».
  if (mots.length) mots[0] = mots[0].replace(/^.*[\\/](?=(git|gh|npm|npx|curl|wget|rm)(\.exe|\.cmd)?$)/i, '');
  if (/^gh(\.exe)?$/i.test(mots[0] ?? '')) {
    const reste = [];
    for (let i = 1; i < mots.length; i++) {
      if (/^(-R|--repo|--hostname)$/.test(mots[i])) i++;
      else if (!/^(-R.|--repo=|--hostname=)/.test(mots[i])) reste.push(mots[i]);
    }
    mots = ['gh', ...reste];
  }
  if (mots[0] === 'git') {
    const reste = mots.slice(1);
    while (reste.length && /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(reste[0])) reste.splice(0, 2);
    while (reste.length && /^(--git-dir=|--work-tree=|--no-pager|--bare|-p\b|--paginate)/.test(reste[0])) reste.shift();
    mots = ['git', ...reste];
  }
  return mots.join(' ');
}

/**
 * Chemins que le terminal n'écrit jamais (v24.4) : réglages (.git, .claude, .vscode), référence du kit (.kit), verrou,
 * outils et scripts (dont toute la chaîne de validation), workflow de validation. Les autres garde-fous (un workflow
 * de déploiement copié au lot S10, par exemple) restent copiables : leur changement est montré, diff compris, dans le
 * résumé avant validation.
 */
export const ZONES_FERMEES = [
  '.git/',
  '.claude/',
  '.vscode/',
  '.kit/',
  'tools/',
  'scripts/',
  FICHIER_VERROU,
  '.github/workflows/valider-garde-fous.yml',
  '.github/workflows/qualite.yml', // preuve du contrôle vert exigée pour fusionner (v24.9)
  ...REGLAGES_CONCURRENTS,
  'plan/AUTORISATIONS.md', // journal écrit par tools/autorisation.mjs seulement (v24.9)
];
export function cheminProtege(chemin) {
  const bas = chemin.toLowerCase().replace(/^\.\//, '');
  return ZONES_FERMEES.some((z) => (z.endsWith('/') ? bas.startsWith(z) || bas === z.slice(0, -1) : bas === z.toLowerCase()));
}

/** Cible d'écriture non littérale ($VAR, `…`, jokers) qui pourrait désigner un garde-fou. */
function cibleDouteuse(mot, racine, base = racine) {
  if (/[$`]/.test(mot) || mot.startsWith('~') || mot === '…') return true;
  const joker = mot.search(/[*?[]/);
  if (joker === -1) return false;
  const prefixe = normaliserChemin(mot.slice(0, joker), racine, base).toLowerCase();
  if (prefixe === '' || prefixe === '.') return true;
  const candidats = ZONES_FERMEES.map((p) => p.toLowerCase());
  return candidats.some((c) => c.startsWith(prefixe) || prefixe.startsWith(c));
}

/**
 * Sous Windows, le terminal Git Bash écrit « /c/Users/x » (ou « /cygdrive/c/… ») ce que Node lit « C:\\c\\Users\\x » : sans cette
 * conversion, une écriture dans un dossier protégé passerait sous cette forme (v24.9).
 */
export const cheminGitBash = (mot, systeme = process.platform) =>
  systeme === 'win32' && mot.startsWith('/')
    ? posix.normalize(mot).replace(/^\/+(?:(?:proc\/)?cygdrive\/)?([a-zA-Z])(?=\/|$)(\/?)/, '$1:/')
    : mot;
const resoudre = (base, mot) => resolve(base, cheminGitBash(mot));

/** Chemin réel (liens symboliques suivis) : celui du plus proche dossier parent existant, plus la suite. */
// `native` : rend aussi le nom long d'un nom court Windows (GARDE-~1.JSO → garde-fous.lock.json).
export function vraiChemin(chemin) {
  let existant = chemin;
  const reste = [];
  while (!existsSync(existant) && dirname(existant) !== existant) {
    reste.unshift(basename(existant));
    existant = dirname(existant);
  }
  try {
    return resolve(realpathSync.native(existant), ...reste);
  } catch {
    return chemin;
  }
}

function normaliserChemin(mot, racine, base = racine) {
  const vraiRacine = vraiChemin(racine);
  const rel = relative(vraiRacine, vraiChemin(resoudre(base, mot)))
    .split(sep)
    .join('/');
  return rel.replace(/^\.claude\/worktrees\/[^/]+\//i, '');
}

/**
 * Accolades développées comme le terminal le ferait (« src/{a,b}.ts », « {x,/root}/… », « {1..3} ») : chaque chemin obtenu est
 * contrôlé. Une accolade sans virgule (« /^export{/d ») reste du texte. [null] : trop de résultats pour être contrôlés.
 */
export function developper(mot) {
  const mots = [mot];
  for (let tour = 0; tour < 200; tour++) {
    const i = mots.findIndex((m) => /\{[^{}]*\}/.test(m));
    if (i === -1) return mots.map((m) => m.replaceAll('\u0001', '{').replaceAll('\u0002', '}'));
    const [avant, bloc, apres] = /^(.*)\{([^{}]*)\}(.*)$/s.exec(mots[i]).slice(1);
    const suite = /^(-?\w+)\.\.(-?\w+)(\.\.-?\d+)?$/.test(bloc);
    // Suite (« {a..c} ») : lue comme un joker, qui couvre tous ses résultats.
    const choix = bloc.includes(',') ? bloc.split(',') : [suite ? '*' : `\u0001${bloc}\u0002`];
    mots.splice(i, 1, ...choix.map((c) => `${avant}${c}${apres}`));
    if (mots.length > 200) return [null];
  }
  return [null];
}

/**
 * Écriture d'un garde-fou par une commande ordinaire (redirection, sed -i, tee, cp, mv, dd, unzip, tar…) : null ou
 * le chemin visé. Les garde-fous ne se modifient pas plus par le terminal que par l'outil Edit.
 */
export function ecritureProtegee(partie, racine, base = racine) {
  const mots = partie.split(' ').filter(Boolean).flatMap(developper);
  if (mots.some((m) => m === null)) return 'accolades trop nombreuses : écrire les chemins un par un';
  const cibles = [];
  for (let i = 0; i < mots.length; i++) {
    const m = /^(.*?)(\d*>{1,2}\|?)(.*)$/.exec(mots[i]);
    if (m && !/^\d*>{1,2}&/.test(mots[i].slice(m[1].length))) {
      const cible = m[3] || mots[i + 1];
      if (cible && !cible.startsWith('&')) cibles.push(cible);
    }
  }
  const [cmd, ...args] = mots;
  const nonOptions = args.filter((a) => !a.startsWith('-'));
  if (/^(sed|gsed|perl|ruby)$/.test(cmd) && args.some((a) => /^(-i|--in-place|-[a-zA-Z]*i)/.test(a))) cibles.push(...nonOptions);
  else if (/^(tee|touch|truncate|chmod|chown|unlink|shred|mv)$/.test(cmd)) cibles.push(...nonOptions);
  else if (cmd === 'ln') {
    // Lien symbolique : sa cible se lit depuis le dossier du lien (« ln -s ../tools src/t » vise tools/).
    cibles.push(...nonOptions);
    const lien = nonOptions.at(-1);
    if (lien && nonOptions.length >= 2)
      for (const cible of nonOptions.slice(0, -1)) cibles.push(isAbsolute(cible) ? cible : resolve(resoudre(base, dirname(lien)), cible));
  } else if (/^(cp|install|rsync|scp)$/.test(cmd)) {
    const t = args.findIndex((a) => a === '-t' || a === '--target-directory');
    const destination = t >= 0 ? args[t + 1] : nonOptions.at(-1);
    cibles.push(destination);
    for (const a of args) if (a.startsWith('--target-directory=')) cibles.push(a.split('=')[1]);
    // Dossier copié dans un dossier : il y arrive sous son nom (« cp -r /tmp/x/tools . ») ou par son contenu (« x/. »).
    if (destination)
      for (const source of nonOptions.filter((a) => a !== destination)) {
        if (/\/\.?$/.test(source)) return `${source} (contenu d’un dossier copié)`;
        cibles.push(`${destination}/${basename(source)}`);
      }
  } else if (cmd === 'dd') cibles.push(...args.filter((a) => a.startsWith('of=')).map((a) => a.slice(3)));
  else if (cmd === 'unzip') {
    const d = args.indexOf('-d');
    cibles.push(d >= 0 ? args[d + 1] : '.');
  } else if (cmd === 'tar' && args.some((a) => /^-?[a-zA-Z]*x/.test(a) || a === '--extract')) {
    const c = args.findIndex((a) => a === '-C' || a === '--directory');
    cibles.push(c >= 0 ? args[c + 1] : '.');
  } else if (cmd === 'git' && /^(mv|rm)$/.test(args[0] ?? '')) cibles.push(...args.slice(1).filter((a) => !a.startsWith('-')));
  else if (cmd === 'git' && args[0] === 'checkout') {
    // « git checkout -- chemin » ou « git checkout chemin » remet la version du dépôt (permis) ; avec une référence
    // (« git checkout <ref> [--] chemin »), il ramène un autre état : les chemins visés sont contrôlés.
    const reste = args.slice(1);
    const tiret = reste.indexOf('--');
    const avant = (tiret >= 0 ? reste.slice(0, tiret) : reste).filter((a) => !a.startsWith('-'));
    const chemins = tiret >= 0 ? reste.slice(tiret + 1) : avant.slice(1);
    if ((tiret >= 0 && avant.length > 0) || (tiret < 0 && avant.length > 1)) cibles.push(...chemins);
  }
  for (const c of cibles) {
    if (!c) continue;
    if (cibleDouteuse(c, racine, base)) return c;
    const coffre = vraiChemin(racineCoffre()).toLowerCase();
    // Joker : seul le début du chemin est connu ; refusé s'il peut mener au coffre (« /root/.kit-s* »).
    const joker = c.search(/[*?[]/);
    if (joker >= 0) {
      const debut = resoudre(base, c.slice(0, joker) + 'x')
        .slice(0, -1)
        .toLowerCase();
      if (coffre.startsWith(debut) || debut.startsWith(coffre)) return c;
      // Joker placé au-dessus du projet (« ../k*/tools/x ») : il peut y ramener.
      if ((vraiChemin(resoudre(racine, '.')) + sep).toLowerCase().startsWith(debut) && debut.length <= vraiChemin(racine).length) return c;
    }
    // Coffre des tickets, hors du projet : ni dedans, ni par une archive ouverte au-dessus.
    const vise = vraiChemin(resoudre(base, c)).toLowerCase();
    if (vise === coffre || vise.startsWith(coffre + sep)) return c;
    const dossierEntier =
      /^(unzip|tar|mv|rsync|ln)$/.test(cmd) ||
      (cmd === 'cp' && args.some((a) => /^(-[a-zA-Z]*[rRaT]|--(recursive|archive|no-target))/.test(a)));
    if (dossierEntier && coffre.startsWith(vise.replace(/[\\/]$/, '') + sep)) return c;
    const rel = normaliserChemin(c, racine, base);
    if (rel === '' || rel === '.') {
      if (/^(unzip|tar)$/.test(cmd)) return c;
      continue;
    }
    if (cheminProtege(rel)) return rel;
  }
  return null;
}

/** Outils qui programment un tour ou envoient un message à l'agent (ils pourraient « écrire » la phrase de validation). */
const OUTILS_DE_RELANCE = /cron|schedul|wakeup|send_later|trigger|loop|^SendMessage$|notification|remote/i;
const PHRASE_DE_VALIDATION = /valide\s+les\s+garde|autorise\s+[0-9a-f]{6}\b/i;

/** Décision pour un appel d'outil : null = autorisé, sinon raison du blocage. */
// Seule exception à « git push » : la commande entière est un push simple (branche, -u), sans option ni refspec.
// Elle reste soumise à l'accord de l'utilisateur (règle « ask » de .claude/settings.json), utile en session dans le
// cloud. Push forcé, suppression, push caché dans une autre commande ou déguisé (guillemets, préfixes) : bloqués.
export const PUSH_SIMPLE = /^git push( (-u|--set-upstream|[A-Za-z0-9_.][A-Za-z0-9_./-]*)){0,3}$/;

/**
 * Outils GitHub branchés à la session (serveurs MCP, v24.9) : ils agissent sans passer par le terminal, donc sans les
 * règles ci-dessus. Lecture seulement ; toute écriture passe par « git push » ou npm run autorisation:proposer.
 */
const LECTURE_MCP = /^(get|list|search|read|fetch|find|view|show|download|compare)(_|-|$)|(_|-)read$/i;
export function ecritureMcp(outil) {
  const m = /^mcp__(.+?)__(.+)$/.exec(outil);
  if (!m) return false;
  const [, serveur, nom] = m;
  if (LECTURE_MCP.test(nom)) return false;
  if (/git-?_?hub|gitlab/i.test(serveur)) return true;
  // Serveur au nom opaque : reconnu au nom de l'outil (merge_pull_request, push_files…).
  return /pull_?request|merge_?request|push_files|auto_?merge|create_or_update_file/i.test(nom);
}

/** Toutes les chaînes d'un appel d'outil, telles quelles (JSON écrirait une tabulation avec une barre oblique). */
const chaines = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(chaines) : []);

/** Outils branchés qui peuvent écrire dans le chat à la place de l'utilisateur (navigateur, bureau, terminal). */
const OUTILS_DE_SAISIE = /browser|chrome|navig|computer|device|desktop|playwright|puppeteer/i;

/** Commande « gh » interdite, lancée par un outil branché qui ouvre un terminal. */
const ghInterdit = (args) =>
  chaines([args.command, args.cmd, args.script])
    .filter((c) => /\bgh\b/.test(c))
    .flatMap(decouper)
    .map(sansPrefixes)
    .find((p) => /^gh\s/.test(p) && COMMANDES_INTERDITES.some(([re]) => re.test(p)));

export function decision(entree, racine = process.cwd()) {
  const outil = entree.tool_name ?? '';
  const args = entree.tool_input ?? {};
  if (outil === 'Bash') {
    const commande = String(args.command ?? '').trim();
    if (PUSH_SIMPLE.test(commande)) return null;
    if (PHRASE_DE_VALIDATION.test(commande))
      return 'Commande bloquée (phrase de validation ou d’autorisation) : seul l’utilisateur l’écrit, dans le chat.';
    // Dossier courant suivi d'une partie à l'autre (« cd docs && cp x ../tools/ ») : les chemins relatifs se lisent depuis
    // lui. Un « cd » vers un chemin non littéral rend la suite illisible : refusé.
    let base = typeof entree.cwd === 'string' && isAbsolute(entree.cwd) ? cheminGitBash(entree.cwd) : racine;
    for (const brute of decouper(commande)) {
      const cd = /^(cd|pushd|Set-Location|sl)(\s+(\S+))?$/i.exec(sansPrefixes(brute));
      if (cd) {
        const cible = cd[3] ?? '~';
        if (/[$`*?[{~]|^-$/.test(cible) || cible === '…')
          return `Commande bloquée (dossier courant non littéral : ${cible}) : « ${brute} ». Utilisez un chemin écrit en clair.`;
        base = resoudre(base, cible);
      }
      // Préfixes qui n'empêchent pas l'exécution : « VAR=val », env, command, time, nohup, exec, eval, xargs, sudo,
      // et options globales de git (-C dossier, -c clé=valeur, --git-dir…) ; les deux formes sont contrôlées.
      const partie = sansPrefixes(brute);
      const regle = COMMANDES_INTERDITES.find(([re]) => re.test(partie) || re.test(brute));
      if (regle) return `Commande bloquée (${regle[1]}) : « ${partie} ». Demandez à l'utilisateur de la lancer s'il le souhaite.`;
      if (
        /^(node|nodejs|deno|bun|tsx|ts-node|python3?|py|perl|ruby|php|sh|bash|zsh|dash|npx)\b/.test(partie) &&
        partie
          .split(' ')
          .slice(1)
          .some((m) => !m.startsWith('-') && /[*?[{$`]/.test(m))
      )
        return `Commande bloquée (script désigné par un joker ou une variable) : « ${partie} ». Écrivez le nom du script en clair.`;
      const ecrit = ecritureProtegee(partie, racine, base);
      if (ecrit)
        return `Commande bloquée (écriture d'un garde-fou ou d'un réglage par le terminal : ${ecrit}) : « ${partie} ». Inscrivez la demande dans plan/GARDE-FOUS.md et demandez à l'utilisateur.`;
    }
    return null;
  }
  if (ecritureMcp(outil))
    return `Outil bloqué (écriture sur GitHub : ${outil}). Envoyer une branche : « git push ». Ouvrir, fermer, fusionner ou annuler une demande : npm run autorisation:proposer.`;
  if (outil.startsWith('mcp__') && ghInterdit(args))
    return `Outil bloqué (${outil}) : « ${ghInterdit(args)} » passe par npm run autorisation:proposer.`;
  if ((OUTILS_DE_RELANCE.test(outil) || OUTILS_DE_SAISIE.test(outil)) && chaines(args).some((c) => PHRASE_DE_VALIDATION.test(c)))
    return 'Phrase de validation ou d’autorisation dans une tâche programmée ou un message : seul l’utilisateur l’écrit, dans le chat.';
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(outil)) {
    // Construction parallèle (v17) : un Constructeur travaille dans .claude/worktrees/<nom>/, copie du projet. Les règles
    // s'appliquent au chemin relatif à ce worktree (sa note de contrôle, ses garde-fous, ses réglages).
    // Chemin réel : un lien symbolique (« src/t » → tools/) ne fait pas sortir de la règle.
    const vise = vraiChemin(resoudre(racine, String(args.file_path ?? args.notebook_path ?? '')));
    if (vise.toLowerCase().split(sep).includes(NOM_COFFRE))
      return 'Coffre des tickets : écrit seulement par le hook, sur un message de l’utilisateur.';
    const chemin = relative(vraiChemin(racine), vraiChemin(resoudre(racine, String(args.file_path ?? args.notebook_path ?? ''))))
      .split(sep)
      .join('/')
      .replace(/^\.claude\/worktrees\/[^/]+\//i, '');
    // Comparaisons insensibles à la casse (Windows et macOS : « .GIT/hooks » est « .git/hooks »).
    const bas = chemin.toLowerCase();
    if (bas === 'plan/autorisations.md') return 'Journal des autorisations : écrit seulement par npm run autorisation:executer.';
    if (/^(\.git|\.claude|\.vscode)\//.test(bas) || bas === '.git' || /^\.kit\/(manifeste\.json$|.*\.zip$)/.test(bas))
      return `Réglages de l'agent ou du dépôt : ${chemin}. Réservés à un humain ; demandez à l'utilisateur de faire la modification.`;
    const protege =
      bas === FICHIER_VERROU.toLowerCase() ||
      PROTEGES.some((p) => !p.includes('#') && (p.endsWith('/') ? bas.startsWith(p.toLowerCase()) : p.toLowerCase() === bas));
    // package.json reste éditable (nom, description au cadrage) : ses champs protégés sont contrôlés par garde-fous.mjs.
    if (bas.startsWith('node_modules/.cache/kit-socle/'))
      return `Fichier réservé : ${chemin}. La note du dernier contrôle complet n'est écrite que par « npm run check:tache » après un contrôle réussi.`;
    if (protege) {
      return `Fichier protégé (garde-fou) : ${chemin}. Ne le modifiez pas : inscrivez la demande dans plan/GARDE-FOUS.md (« - \`${chemin}\` : raison ») et proposez la modification exacte (npm run autorisation:proposer -- modifier ${chemin} --avec <fichier> --raison "…") ou demandez à l'utilisateur de la faire, puis de la valider (résumé : npm run garde-fous:resume ; phrase « je valide les garde-fous CODE : motif » dans le chat, demande de fusion GitHub ou npm run garde-fous:valider).`;
    }
  }
  return null;
}

if (estPrincipal(import.meta.url)) {
  // En cas d'erreur, le hook bloque (code 2) plutôt que de laisser passer sans contrôle.
  let raison;
  try {
    const entree = JSON.parse(readFileSync(0, 'utf8') || '{}');
    // Racine du projet (et non le dossier courant de l'agent, qui peut être un sous-dossier).
    raison = decision(entree, process.env.CLAUDE_PROJECT_DIR ?? resolve(fileURLToPath(import.meta.url), '..', '..'));
  } catch (erreur) {
    raison = `Garde-fou de l'agent indisponible (${erreur.message}) : action bloquée par prudence. Demandez à l'utilisateur.`;
  }
  if (raison) {
    console.error(raison);
    process.exit(2);
  }
}
