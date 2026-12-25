// État du contrôle « Qualité » sur GitHub (v24.6) : npm run ci:etat
// Distingue « en échec » (un contrôle a trouvé un défaut : à corriger) de « non exécuté » (GitHub Actions désactivé ou
// restreint par l'organisation, démarrage refusé, forfait épuisé : rien à corriger dans le code). Un agent ne cherche
// donc jamais à « réparer » un échec qui n'en est pas un. Lecture seule ; demande GitHub CLI (gh) connecté.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Conclusions de GitHub qui veulent dire « le contrôle n'a pas tourné ». */
const NON_EXECUTE = new Set(['startup_failure', 'action_required', 'stale']);

/**
 * Classe l'état (fonction pure, testée).
 * permissions : réponse de GET /repos/{o}/{r}/actions/permissions (ou null si illisible) ;
 * branche, demande : hors main, GitHub ne contrôle qu'à partir de la demande de fusion (v24.8) ; demande = ouverte, ou null si illisible ;
 * tete : commit actuel, s'il est différent du commit contrôlé, le résultat ne parle pas de ce code (v24.7) ;
 * run : dernier passage du workflow qualite.yml sur la branche (ou null) ; jobs : ses jobs (ou null).
 */
export function classerEtat({ permissions, run, jobs, tete = null, envoye = true, branche = 'main', demande = false }) {
  if (permissions && permissions.enabled === false)
    return { etat: 'non-execute', raison: 'GitHub Actions est désactivé pour ce dépôt (réglage du dépôt ou de l’organisation).' };
  if (!run && !envoye) return { etat: 'pas-envoye', raison: 'ce commit n’est pas encore sur GitHub.' };
  if (!run && branche !== 'main' && demande)
    return {
      etat: 'non-execute',
      raison: `demande de fusion ouverte pour ${branche}, mais aucun contrôle lancé : conflit avec main à résoudre, ou GitHub Actions coupé.`,
    };
  if (!run && branche !== 'main') {
    if (demande === null)
      return { etat: 'inconnu', raison: `demandes de fusion de ${branche} illisibles : voir l’onglet Actions du dépôt.` };
    const reserve = permissions ? '' : ' Réglages GitHub Actions illisibles d’ici : si Actions est coupé, npm run check:lot -- --forcer.';
    return { etat: 'sans-demande', raison: `la branche ${branche} n’a pas encore de demande de fusion (pull request).${reserve}` };
  }
  if (!run)
    return {
      etat: 'non-execute',
      raison: 'aucun passage du contrôle « Qualité » sur cette branche (GitHub Actions désactivé, ou rien envoyé depuis).',
    };
  // Un ancien résultat ne vaut pas pour le code actuel ; un démarrage refusé, si : le prochain le sera sans doute aussi.
  const autreCode =
    tete && run.head_sha && run.head_sha !== tete
      ? { etat: 'pas-envoye', raison: `dernier contrôle fait sur un autre commit (${run.head_sha.slice(0, 7)}) : ${run.html_url}` }
      : null;
  if (run.status !== 'completed') return autreCode ?? { etat: 'en-cours', raison: `passage en cours : ${run.html_url}` };
  if (run.conclusion === 'success') {
    if (autreCode) return autreCode;
    if (branche.startsWith('garde-fous/') && !Array.isArray(jobs))
      return { etat: 'inconnu', raison: `étapes du passage illisibles : ${run.html_url}` };
    // Demande « garde-fous/… » : le contrôle complet est sauté sans que « Même code déjà contrôlé ? » ait
    // répondu ; « réussi » ferait croire que le code a été testé. S'il a répondu, le même code est déjà passé au vert.
    const etapes = (Array.isArray(jobs) ? jobs : []).flatMap((j) => j.steps ?? []);
    const sautee = etapes.some((s) => /Contrôle complet|check:lot/.test(s.name) && s.conclusion === 'skipped');
    const dejaVert = etapes.some((s) => /déjà contrôlé/.test(s.name) && s.conclusion === 'success');
    if (sautee && !dejaVert) return { etat: 'garde-fous', raison: run.html_url };
    return { etat: 'reussi', raison: run.html_url };
  }
  if (run.conclusion === 'cancelled')
    return autreCode ?? { etat: 'annule', raison: `passage annulé (envoi plus récent) : ${run.html_url}` };
  if (run.conclusion === 'skipped')
    return { etat: 'non-execute', raison: `passage sauté (dépôt modèle, ou condition du workflow) : ${run.html_url}` };
  if (
    NON_EXECUTE.has(run.conclusion) ||
    (Array.isArray(jobs) && jobs.length === 0) ||
    (Array.isArray(jobs) && jobs.every((j) => (j.steps ?? []).length === 0))
  )
    return {
      etat: 'non-execute',
      raison: `GitHub n’a pas pu démarrer le contrôle (${run.conclusion}) : Actions restreint par l’organisation, action non autorisée ou forfait épuisé. Rien à corriger dans le code : ${run.html_url}`,
    };
  if (autreCode) return autreCode;
  const etape = (jobs ?? []).flatMap((j) => j.steps ?? []).find((s) => s.conclusion === 'failure');
  return { etat: 'echec', raison: `${etape ? `étape « ${etape.name} » en échec` : 'en échec'} : ${run.html_url}` };
}

/** Texte pour l'utilisateur et l'agent. */
export function message({ etat, raison }) {
  const titres = {
    reussi: '✅ Qualité : réussi',
    'garde-fous':
      '🟡 Qualité : garde-fous contrôlés seulement (demande « garde-fous/… »). Le code entier est contrôlé à l’envoi sur main qui suit la fusion, ou par npm run check:lot',
    'en-cours': '⏳ Qualité : en cours',
    'pas-envoye':
      '📤 Qualité : ce code n’a pas encore été contrôlé par GitHub. Normal avant l’envoi de fin de lot : le contrôle local suffit d’ici là',
    'sans-demande':
      '📭 Qualité : pas encore contrôlé par GitHub, c’est normal. Une branche l’est à partir de sa demande de fusion ; le contrôle local suffit d’ici là',
    annule: '⏹️ Qualité : annulé',
    echec: '❌ Qualité : en échec, à corriger (skill tests-et-preuves, section 7)',
    'non-execute':
      '⚪ Qualité : non exécuté. Ce n’est pas un échec : la référence est le contrôle local (npm run check:lot). Garde-fous : validation dans le chat ou au terminal (la voie GitHub demande Actions)',
  };
  return `${titres[etat]}\n  ${raison}`;
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8', shell: false });
  if (r.status !== 0) return null;
  try {
    return JSON.parse(r.stdout);
  } catch {
    return null;
  }
}

export function etatCi(branche) {
  if (spawnSync('gh', ['--version'], { shell: false }).status !== 0)
    return {
      etat: 'inconnu',
      raison: 'GitHub CLI (gh) absent ou non connecté : état de la CI illisible d’ici (voir l’onglet Actions du dépôt).',
    };
  if (!branche) return { etat: 'inconnu', raison: 'pas de branche (HEAD détaché) : état de la CI non lu.' };
  const permissions = gh(['api', 'repos/{owner}/{repo}/actions/permissions']);
  const runs = gh(['api', `repos/{owner}/{repo}/actions/workflows/qualite.yml/runs?branch=${encodeURIComponent(branche)}&per_page=1`]);
  // API illisible (réseau, quota, droits) : on ne sait pas. Ce n'est ni un échec ni « non exécuté ».
  if (runs === null) return { etat: 'inconnu', raison: 'API GitHub illisible (réseau, quota ou droits) : voir l’onglet Actions du dépôt.' };
  const run = runs?.workflow_runs?.[0] ?? null;
  const jobs = run ? (gh(['api', `repos/{owner}/{repo}/actions/runs/${run.id}/jobs`])?.jobs ?? null) : null;
  // Demande ouverte pour cette branche : true, false, ou null si illisible.
  const demandes = run ? [] : gh(['pr', 'list', '--head', branche, '--state', 'open', '--json', 'number']);
  const demande = Array.isArray(demandes) ? demandes.length > 0 : null;
  const git = (...args) => spawnSync('git', args, { encoding: 'utf8', shell: false });
  const tete = git('rev-parse', 'HEAD').stdout?.trim() || null;
  const envoye = tete ? Boolean(git('branch', '-r', '--contains', tete).stdout?.trim()) : true;
  return classerEtat({ permissions, run, jobs, tete, envoye, branche, demande });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const branche = spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).stdout.trim();
  const etat = etatCi(branche);
  console.log(etat.etat === 'inconnu' ? `❔ Qualité : ${etat.raison}` : message(etat));
  process.exit(etat.etat === 'echec' ? 1 : 0);
}
