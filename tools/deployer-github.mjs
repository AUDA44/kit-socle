// Déploiement demandé depuis une conversation (« déploie »), V2 et V3 : lance le bouton GitHub « Déployer »
// (.github/workflows/deployer.yml, installé au cadrage si D5 l'a choisi). Rien ne part sans l'accord d'un humain :
// l'outil refuse si l'environnement GitHub « production » n'exige pas l'approbation d'un relecteur, et GitHub attend
// ensuite cette approbation (Actions › Déployer › Review deployments). Les secrets restent dans GitHub.
//   npm run deployer:github
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const WORKFLOW = '.github/workflows/deployer.yml';

/** Raisons de refuser, d'après l'environnement GitHub « production » (réponse de l'API) et la présence du bouton. */
export function refus({ workflow, environnement }) {
  const raisons = [];
  if (!workflow) raisons.push(`bouton absent (${WORKFLOW}) : il s'installe au cadrage si la livraison par GitHub a été choisie (D5).`);
  if (!environnement) raisons.push('environnement GitHub « production » introuvable : créez-le (Settings › Environments).');
  else {
    const relecteurs = (environnement.protection_rules ?? []).filter(
      (r) => r.type === 'required_reviewers' && (r.reviewers ?? []).length > 0,
    );
    if (!relecteurs.length)
      raisons.push(
        'l’environnement « production » n’exige aucune approbation : ajoutez-vous comme relecteur requis (Settings › Environments › production › Required reviewers).',
      );
  }
  return raisons;
}

function gh(args) {
  return spawnSync('gh', args, { encoding: 'utf8', shell: process.platform === 'win32' });
}

export function deployerParGithub(racine = '.') {
  if (gh(['--version']).status !== 0) {
    console.error('[deployer:github] GitHub CLI (gh) absent ou non connecté : installez-le et lancez « gh auth login ».');
    return 1;
  }
  const api = gh(['api', 'repos/{owner}/{repo}/environments/production']);
  let environnement = null;
  try {
    environnement = api.status === 0 ? JSON.parse(api.stdout) : null;
  } catch {
    environnement = null;
  }
  const raisons = refus({ workflow: existsSync(join(racine, WORKFLOW)), environnement });
  if (raisons.length) {
    console.error(`[deployer:github] Déploiement refusé :\n${raisons.map((r) => `  - ${r}`).join('\n')}`);
    return 1;
  }
  const branche = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  const lancement = gh(['workflow', 'run', 'deployer.yml', '--ref', branche, '-f', 'confirmation=DEPLOYER']);
  if (lancement.status !== 0) {
    console.error(`[deployer:github] Lancement refusé par GitHub :\n${lancement.stderr}`);
    return 1;
  }
  console.log(
    `[deployer:github] Demande envoyée (branche ${branche}). GitHub attend maintenant votre approbation : Actions › Déployer › « Review deployments ». Sans elle, rien n’est déployé.`,
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(deployerParGithub());
