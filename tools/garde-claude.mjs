// Hook « PreToolUse » de Claude Code (déclaré dans .claude/settings.json).
// Bloque (code 2) les commandes de contournement et l'édition directe des garde-fous ; le message est renvoyé à l'agent.
// Équivalent, pour GitHub Copilot, des règles « false » de .vscode/settings.json et du verrou tools/garde-fous.mjs.
import { readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROTEGES, FICHIER_VERROU } from './garde-fous.mjs';

export const COMMANDES_INTERDITES = [
  // git accepte les options abrégées (--no-veri, --no-v…) : toute abréviation de --no-verify est bloquée.
  [/(^|\s)--no-v[a-z-]*(?=\s|$)|\bcore\.hookspath\b|^git commit\b.*\s-[a-zA-Z]*n[a-zA-Z]*\b/i, 'contournement du hook de commit'],
  [
    /garde-fous:valider|garde-fous(\.mjs)?\b.*--valider|\b(GARDE_FOUS_VALIDE|GARDE_FOUS_HORS_TERMINAL|GITHUB_ACTIONS)\b\s*=/,
    'validation des garde-fous réservée à un humain',
  ],
  [/^git (push|config|reset --hard|clean|update-ref|filter-branch|rebase)\b/i, 'opération git réservée à un humain'],
  [/\b(curl|wget|Invoke-WebRequest|iwr|Invoke-RestMethod|irm|ssh|scp)\b/, 'accès réseau'],
  [/^(rm|rmdir|del|rd|Remove-Item)\b/, 'suppression de fichiers'],
  // Lecture permise (cat, head, type…), toute autre commande qui vise la note est bloquée.
  [
    /^(?!(cat|head|tail|type|Get-Content|ls|dir|rg|grep|findstr|Select-String|git (diff|log|show|status|restore))\s[^>]*$).*(controle-complet\.json|\.cache\/kit-socle)/,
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
    /^(cd|pushd|Set-Location|sl)\s+\S*(\.claude|\.vscode|\.git)\b/i,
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
  if (mots[0] === 'git') {
    const reste = mots.slice(1);
    while (reste.length && /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(reste[0])) reste.splice(0, 2);
    while (reste.length && /^(--git-dir=|--work-tree=|--no-pager|--bare|-p\b|--paginate)/.test(reste[0])) reste.shift();
    mots = ['git', ...reste];
  }
  return mots.join(' ');
}

/** Décision pour un appel d'outil : null = autorisé, sinon raison du blocage. */
// Seule exception à « git push » : la commande entière est un push simple (branche, -u), sans option ni refspec.
// Elle reste soumise à l'accord de l'utilisateur (règle « ask » de .claude/settings.json), utile en session dans le
// cloud. Push forcé, suppression, push caché dans une autre commande ou déguisé (guillemets, préfixes) : bloqués.
export const PUSH_SIMPLE = /^git push( (-u|--set-upstream|[A-Za-z0-9_.][A-Za-z0-9_./-]*)){0,3}$/;

export function decision(entree, racine = process.cwd()) {
  const outil = entree.tool_name ?? '';
  const args = entree.tool_input ?? {};
  if (outil === 'Bash') {
    const commande = String(args.command ?? '').trim();
    if (PUSH_SIMPLE.test(commande)) return null;
    for (const brute of decouper(commande)) {
      // Préfixes qui n'empêchent pas l'exécution : « VAR=val », env, command, time, nohup, exec, eval, xargs, sudo,
      // et options globales de git (-C dossier, -c clé=valeur, --git-dir…) ; les deux formes sont contrôlées.
      const partie = sansPrefixes(brute);
      const regle = COMMANDES_INTERDITES.find(([re]) => re.test(partie) || re.test(brute));
      if (regle) return `Commande bloquée (${regle[1]}) : « ${partie} ». Demandez à l'utilisateur de la lancer s'il le souhaite.`;
    }
    return null;
  }
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(outil)) {
    // Construction parallèle (v17) : un Constructeur travaille dans .claude/worktrees/<nom>/, copie du projet. Les règles
    // s'appliquent au chemin relatif à ce worktree (sa note de contrôle, ses garde-fous, ses réglages).
    const chemin = relative(racine, resolve(racine, String(args.file_path ?? args.notebook_path ?? '')))
      .split(sep)
      .join('/')
      .replace(/^\.claude\/worktrees\/[^/]+\//i, '');
    // Comparaisons insensibles à la casse (Windows et macOS : « .GIT/hooks » est « .git/hooks »).
    const bas = chemin.toLowerCase();
    if (/^(\.git|\.claude|\.vscode)\//.test(bas) || bas === '.git')
      return `Réglages de l'agent ou du dépôt : ${chemin}. Réservés à un humain ; demandez à l'utilisateur de faire la modification.`;
    const protege =
      bas === FICHIER_VERROU.toLowerCase() ||
      PROTEGES.some((p) => !p.includes('#') && (p.endsWith('/') ? bas.startsWith(p.toLowerCase()) : p.toLowerCase() === bas));
    // package.json reste éditable (nom, description au cadrage) : ses champs protégés sont contrôlés par garde-fous.mjs.
    if (bas.startsWith('node_modules/.cache/kit-socle/'))
      return `Fichier réservé : ${chemin}. La note du dernier contrôle complet n'est écrite que par « npm run check:tache » après un contrôle réussi.`;
    if (protege) {
      return `Fichier protégé (garde-fou) : ${chemin}. Ne le modifiez pas : inscrivez la demande dans plan/GARDE-FOUS.md (« - \`${chemin}\` : raison ») et demandez à l'utilisateur de faire la modification puis « npm run garde-fous:valider ».`;
    }
  }
  return null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
