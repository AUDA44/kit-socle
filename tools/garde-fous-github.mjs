// Validation des garde-fous par GitHub (v24.4), quand le chat ne peut pas capter la phrase de validation (GitHub
// Copilot) ou à la demande de l'utilisateur : lance le workflow « Valider les garde-fous » sur main, attend la demande
// de fusion qu'il prépare (branche garde-fous/<run>) et en donne le lien. Rien n'est validé tant que l'utilisateur n'a
// pas fusionné lui-même cette demande (appli GitHub ou site) ; l'agent n'a pas le droit de la fusionner.
//   npm run garde-fous:github -- "motif"     (seulement sur demande explicite de l'utilisateur)
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { estPrincipal } from './principal.mjs';

export const WORKFLOW = '.github/workflows/valider-garde-fous.yml';
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** « propriétaire/dépôt » d'après le dépôt distant origin (https ou ssh). */
export function nomDepot(url) {
  return /github\.com[:/]([^/]+\/[^/.]+?)(\.git)?\/?$/.exec(String(url ?? '').trim())?.[1] ?? null;
}

function gh(args) {
  // Sans shell, y compris sous Windows (gh.exe se lance directement) : le motif et l'URL ne sont jamais réinterprétés.
  return spawnSync('gh', args, { encoding: 'utf8', shell: false });
}
function json(args) {
  const r = gh(args);
  if (r.status !== 0) return null;
  try {
    return JSON.parse(r.stdout);
  } catch {
    return null;
  }
}

/** Demandes en attente sur la branche principale distante ; null si on ne peut pas le savoir. */
export function enAttenteSurPrincipale(racine) {
  const git = (...args) => spawnSync('git', args, { cwd: racine, encoding: 'utf8' });
  if (git('fetch', '--quiet', 'origin', 'main').status !== 0) return null;
  const r = git('show', 'FETCH_HEAD:plan/GARDE-FOUS.md');
  if (r.status !== 0) return null;
  const section = r.stdout.split(/^## /m).find((s) => s.startsWith('Demandes en attente')) ?? '';
  return [...section.matchAll(/^-\s*`[^`]+`\s*:/gm)].length;
}

/** Raisons de refuser avant tout lancement. */
export function refus({ motif, workflow, ghDisponible }) {
  const raisons = [];
  if (!ghDisponible) raisons.push('GitHub CLI (gh) absent ou non connecté : installez-le et lancez « gh auth login ».');
  if (!workflow) raisons.push(`workflow absent (${WORKFLOW}) : il arrive avec le kit v24.4.`);
  if (!motif || motif.trim().length < 3) raisons.push('motif obligatoire : npm run garde-fous:github -- "motif".');
  return raisons;
}

export async function validerParGithub(racine = '.', motif = '', { delaiMs = 240_000, pasMs = 10_000 } = {}) {
  const raisons = refus({ motif, workflow: existsSync(join(racine, WORKFLOW)), ghDisponible: gh(['--version']).status === 0 });
  if (raisons.length) {
    console.error(`[garde-fous:github] Refusé :\n${raisons.map((r) => `  - ${r}`).join('\n')}`);
    return 1;
  }
  const depot = nomDepot(spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: racine, encoding: 'utf8' }).stdout);
  if (json(['api', 'repos/{owner}/{repo}/actions/permissions'])?.enabled === false) {
    console.error(
      '[garde-fous:github] GitHub Actions est désactivé pour ce dépôt : la voie GitHub ne peut pas tourner. Validez dans le chat (phrase avec le code du résumé) ou au terminal.',
    );
    return 1;
  }
  const surMain = enAttenteSurPrincipale(racine);
  if (surMain === 0) {
    console.error(
      '[garde-fous:github] Rien à valider sur la branche principale : ce workflow ne lit qu’elle. Les garde-fous changés sur une branche se valident par « npm run garde-fous:kit » (mise à jour identique au kit publié), par la phrase dans le chat, ou ici après la fusion de la branche.',
    );
    return 1;
  }
  const depart = Date.now();
  const lancement = gh(['workflow', 'run', 'valider-garde-fous.yml', '--ref', 'main', '-f', `motif=${motif.trim()}`]);
  if (lancement.status !== 0) {
    console.error(`[garde-fous:github] Lancement refusé par GitHub :\n${lancement.stderr}`);
    return 1;
  }
  console.log('[garde-fous:github] Workflow « Valider les garde-fous » lancé sur main : préparation du résumé et de la demande de fusion…');
  for (let ecoule = 0; ecoule < delaiMs; ecoule += pasMs) {
    await attendre(pasMs);
    const runs = json(['api', 'repos/{owner}/{repo}/actions/workflows/valider-garde-fous.yml/runs?event=workflow_dispatch&per_page=5']);
    const run = (runs?.workflow_runs ?? []).find((r) => Date.parse(r.created_at) >= depart - 60_000);
    if (!run || run.status !== 'completed') continue;
    if (run.conclusion !== 'success') {
      console.error(`[garde-fous:github] Le workflow a échoué (${run.conclusion}) : ${run.html_url}`);
      return 1;
    }
    const pulls = json(['api', `repos/{owner}/{repo}/pulls?state=open&head={owner}:garde-fous/${run.id}`]) ?? [];
    if (pulls.length) {
      console.log(
        `[garde-fous:github] Demande de fusion prête : ${pulls[0].html_url}\n` +
          '  Relisez le résumé puis fusionnez-la vous-même (bouton « Merge », appli GitHub ou site) : c’est votre approbation. Sans elle, rien n’est validé.',
      );
      return 0;
    }
    console.log(
      `[garde-fous:github] Branche garde-fous/${run.id} prête ; les réglages du dépôt ne laissent pas le workflow ouvrir la demande de fusion (réglage conseillé).\n` +
        `  Résumé : ${run.html_url}\n  Ouvrez-la vous-même puis fusionnez-la : https://github.com/${depot ?? '<propriétaire>/<dépôt>'}/compare/main...garde-fous/${run.id}?expand=1`,
    );
    return 0;
  }
  console.error('[garde-fous:github] Le workflow n’est pas terminé après 4 minutes : suivez-le dans l’onglet Actions du dépôt.');
  return 1;
}

if (estPrincipal(import.meta.url)) process.exit(await validerParGithub('.', process.argv.slice(2).join(' ')));
