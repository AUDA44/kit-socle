// GitHub (workflow « Qualité », v24.7) : le même code vient-il de passer au vert ? Cas visé : la fusion d'une demande déjà
// contrôlée, qui relançait 30 minutes de contrôle sur un contenu identique.
// « oui » seulement si un passage réussi de ce workflow, de moins de 3 jours, dans ce dépôt, a vraiment exécuté l'étape
// « Contrôle complet » sur un arbre git (tous les fichiers) identique. Au moindre doute : « non ».
// « garde-fous --strict » tourne dans tous les cas, avant cette question.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { estPrincipal } from './principal.mjs';

export const ETAPE_COMPLETE = 'Contrôle complet';
export const AGE_MAX_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_PASSAGES = 10;

/** Artefact déposé par le workflow après un contrôle complet vert : son nom porte l'arbre git réellement contrôlé. */
export const nomArtefact = (arbre) => `arbre-${arbre}`;

/**
 * Cherche un passage équivalent. `api(chemin)` renvoie le JSON de l'API GitHub (ou lève une erreur).
 * L'arbre vient de l'artefact et non du commit du passage : pour une demande de fusion, GitHub contrôle le résultat de la
 * fusion, qui peut différer du commit de la branche si celle-ci est en retard.
 */
export function chercher({ arbre, depot, passageActuel, api, maintenant = Date.now() }) {
  if (!/^[0-9a-f]{40,64}$/.test(arbre ?? '')) return null;
  const { artifacts = [] } = api(`repos/${depot}/actions/artifacts?name=${nomArtefact(arbre)}&per_page=${MAX_PASSAGES}`);
  for (const a of artifacts) {
    const id = a.workflow_run?.id;
    if (a.expired || a.name !== nomArtefact(arbre) || !id || String(id) === String(passageActuel)) continue;
    const p = api(`repos/${depot}/actions/runs/${id}`);
    if (p.conclusion !== 'success' || p.head_repository?.full_name !== depot) continue;
    if (!/^\.github\/workflows\/qualite\.yml(@|$)/.test(p.path ?? '')) continue;
    if (!(maintenant - Date.parse(p.run_started_at) < AGE_MAX_MS)) continue;
    const { jobs = [] } = api(`repos/${depot}/actions/runs/${id}/jobs`);
    if (jobs.some((j) => (j.steps ?? []).some((e) => e.name === ETAPE_COMPLETE && e.conclusion === 'success'))) return p;
  }
  return null;
}

if (estPrincipal(import.meta.url)) {
  let trouve = null;
  let arbre = '';
  try {
    arbre = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim();
    trouve = chercher({
      arbre,
      depot: process.env.GITHUB_REPOSITORY,
      passageActuel: process.env.GITHUB_RUN_ID,
      api: (chemin) => JSON.parse(execFileSync('gh', ['api', chemin], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })),
    });
  } catch (e) {
    console.log(`[ci] Recherche impossible (${e instanceof Error ? e.message.split('\n')[0] : e}) : contrôle complet.`);
  }
  console.log(
    trouve ? `[ci] Même code déjà contrôlé en entier : ${trouve.html_url}` : '[ci] Aucun contrôle identique récent : contrôle complet.',
  );
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `deja=${trouve ? 'oui' : 'non'}\narbre=${arbre}\n`);
}
