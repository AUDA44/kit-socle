// Déploiement à la demande (question D5 du cadrage, tâche S10). Partie commune aux trois variantes ; la cible propre à
// la variante est dans tools/deploiement-cible.mjs. Point d'entrée : npm run deployer [-- --essai | --retour | --oui].
//
// Garanties : rien n'est déployé sans demande explicite (commande lancée par un humain ou bouton GitHub confirmé) ;
// le code doit être commité ; tous les contrôles (check:lot) passent avant ; l'ancienne version est gardée pour un
// retour arrière ; chaque déploiement est noté dans livraison/deploiements.log. Aucun secret dans le dépôt : la
// configuration est lue dans .env.local (ignoré par git) ou dans les variables d'environnement (secrets GitHub).
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join } from 'node:path';

/** Lit un fichier .env (CLE=valeur, commentaires #, guillemets facultatifs). */
export function lireEnv(fichier = '.env.local') {
  if (!existsSync(fichier)) return {};
  const env = {};
  for (const ligne of readFileSync(fichier, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(ligne);
    if (!m || ligne.trimStart().startsWith('#')) continue;
    env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}

/** Options de la ligne de commande. */
export function lireOptions(args) {
  const inconnues = args.filter((a) => !['--essai', '--retour', '--oui'].includes(a));
  if (inconnues.length)
    throw new Error(
      `Option inconnue : ${inconnues.join(' ')}. Options : --essai (à blanc), --retour (version précédente), --oui (sans confirmation).`,
    );
  return { essai: args.includes('--essai'), retour: args.includes('--retour'), oui: args.includes('--oui') };
}

/** Horodatage utilisable dans un nom de fichier : 20261106-130700. */
export function horodatage(date = new Date()) {
  return date
    .toISOString()
    .replace(/\.\d+Z$/, '')
    .replace(/[-:]/g, '')
    .replace('T', '-');
}

/** Exécute une commande en affichant sa sortie ; renvoie le code de sortie. */
export function executerCommande(commande, args = [], options = {}) {
  const r = spawnSync(commande, args, { stdio: 'inherit', shell: process.platform === 'win32', ...options });
  return r.status ?? 1;
}

/** Exécute une commande et renvoie sa sortie (texte), ou null en cas d'échec. */
export function lireCommande(commande, args = []) {
  const r = spawnSync(commande, args, { encoding: 'utf8', shell: process.platform === 'win32' });
  return r.status === 0 ? r.stdout.trim() : null;
}

async function demanderConsole(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(`${question} `)).trim();
  } finally {
    rl.close();
  }
}

/** Outils réels (remplacés dans les tests). */
export const outilsReels = {
  executer: executerCommande,
  lire: lireCommande,
  demander: demanderConsole,
  interactif: () => Boolean(process.stdin.isTTY),
  /** Bouton GitHub (workflow « deployer.yml ») : seul cas de déploiement réel sans terminal. */
  automatisation: () => process.env.GITHUB_ACTIONS === 'true',
  journal: (ligne) => {
    mkdirSync('livraison', { recursive: true });
    appendFileSync('livraison/deploiements.log', `${ligne}\n`);
  },
  afficher: (texte) => console.log(texte),
  maintenant: () => new Date(),
  /** Module optionnel installé dans le projet (ex. « qualite », choix D8). */
  moduleInstalle: (projet, nom) => existsSync(join(projet, 'src', 'modules', nom)),
};

/**
 * Déroule un déploiement (ou un retour arrière) vers la cible de la variante.
 * Cible : { nom, verifierConfig(env) → variables manquantes, destination(env), controles?(ctx) → étapes en plus,
 *           etapes(ctx) → [{ libelle, faire }], retour(ctx) → [{ libelle, faire }] }.
 * Renvoie le code de sortie (0 = succès).
 */
export async function deployer({ cible, options, env, outils = outilsReels, projet = '.' }) {
  const { afficher } = outils;
  const manquantes = cible.verifierConfig(env);
  if (manquantes.length) {
    afficher(`[deployer] Configuration incomplète pour ${cible.nom} : ${manquantes.join(', ')}.`);
    afficher('[deployer] Renseignez-les dans .env.local (poste) ou dans les secrets GitHub (bouton), voir docs/socle/DEPLOIEMENT.md.');
    return 1;
  }
  const maintenant = outils.maintenant();
  const ctx = { env, horodatage: horodatage(maintenant), outils, essai: options.essai, projet };

  if (!options.retour) {
    const modifications = outils.lire('git', ['status', '--porcelain']);
    if (modifications === null) {
      afficher('[deployer] Dépôt git introuvable : le déploiement part d’une version commitée.');
      return 1;
    }
    if (modifications && !options.essai) {
      afficher(
        '[deployer] Des modifications ne sont pas commitées : committez-les avant de déployer (ce qui est déployé doit être tracé).',
      );
      return 1;
    }
    ctx.version = outils.lire('git', ['rev-parse', '--short', 'HEAD']) ?? 'inconnue';
  }

  const etapes = options.retour
    ? cible.retour(ctx)
    : [
        {
          libelle: 'Garde-fous inchangés sans validation humaine, aucune demande en attente (garde-fous --strict)',
          faire: () =>
            verifierCode(
              outils.executer('node', ['tools/garde-fous.mjs', '--strict'], { cwd: projet }),
              'Garde-fous modifiés ou demande en attente (plan/GARDE-FOUS.md) : rien n’a été déployé.',
            ),
        },
        {
          libelle: 'Conformité complète : plus rien « à confirmer » (conformite --strict)',
          faire: () =>
            verifierCode(
              outils.executer('node', ['tools/conformite.mjs', '--strict'], { cwd: projet }),
              'Conformité incomplète (src/conformite.json, nom de l’application) : rien n’a été déployé.',
            ),
        },
        {
          libelle: 'Contrôles complets (npm run check:lot -- --forcer)',
          faire: () =>
            verifierCode(
              outils.executer('npm', ['run', 'check:lot', '--', '--forcer'], { cwd: projet, ...cible.envControles?.(env) }),
              'Contrôles en échec : rien n’a été déployé.',
            ),
        },
        // Module Qualité installé (choix D8) : reconstruire pour intégrer le rapport du contrôle qui vient de passer.
        ...((outils.moduleInstalle ?? outilsReels.moduleInstalle)(projet, 'qualite')
          ? [
              {
                libelle: 'Rapport qualité intégré à la version livrée (npm run build)',
                faire: () =>
                  verifierCode(outils.executer('npm', ['run', 'build'], { cwd: projet }), 'Construction en échec : rien n’a été déployé.'),
              },
            ]
          : []),
        ...(cible.controles?.(ctx) ?? []),
        ...cible.etapes(ctx),
      ];
  const action = options.retour ? 'Retour à la version précédente' : `Déploiement de la version ${ctx.version}`;
  afficher(`[deployer] ${action} → ${cible.destination(env)}`);
  etapes.forEach((e, i) => afficher(`  ${i + 1}. ${e.libelle}`));

  if (options.essai) {
    afficher('[deployer] Essai à blanc : rien n’a été modifié.');
    return 0;
  }
  // Déploiement réel ou retour : un humain dans un terminal, ou le bouton GitHub. Jamais un agent (pas de terminal).
  if (!outils.interactif() && !(outils.automatisation?.() ?? false)) {
    afficher(
      '[deployer] Déploiement réel réservé à un humain : lancez-le vous-même dans un terminal (ou par le bouton GitHub, saisie « DEPLOYER »).',
    );
    return 1;
  }
  if (!options.oui) {
    if (!outils.interactif()) {
      afficher('[deployer] Confirmation impossible sans terminal : relancez avec --oui (bouton GitHub : saisie « DEPLOYER »).');
      return 1;
    }
    const reponse = await outils.demander(`[deployer] Confirmez-vous ? Tapez « oui » :`);
    if (reponse.toLowerCase() !== 'oui') {
      afficher('[deployer] Abandon : rien n’a été modifié.');
      return 1;
    }
  }

  for (const [i, e] of etapes.entries()) {
    afficher(`[deployer] ${i + 1}/${etapes.length} ${e.libelle}`);
    try {
      await e.faire();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      afficher(`[deployer] ÉCHEC à l’étape « ${e.libelle} » : ${message}`);
      if (i > 0 && !options.retour) afficher('[deployer] Si la nouvelle version est partiellement en place : npm run deployer -- --retour');
      outils.journal(`${maintenant.toISOString()} ÉCHEC ${options.retour ? 'retour' : ctx.version} ${cible.nom} : ${message}`);
      return 1;
    }
  }
  outils.journal(`${maintenant.toISOString()} OK ${options.retour ? 'retour' : ctx.version} ${cible.nom} → ${cible.destination(env)}`);
  afficher(`[deployer] Terminé : ${action.toLowerCase()} → ${cible.destination(env)}.`);
  return 0;
}

/** Lève une erreur si le code de sortie d'une commande n'est pas 0. */
export function verifierCode(code, message) {
  if (code !== 0) throw new Error(message);
}
