// Forme de l'accord de l'utilisateur (v24.10), choisie par application :
//   simple : un « oui » dans le chat suffit pour fermer, fusionner ou annuler une demande au contrôle vert ; une mise à
//            jour identique au kit publié est validée par comparaison (tools/kit-publie.mjs). L'accord n'est pas prouvé.
//   strict : phrase captée par le hook, ou clic sur GitHub (v24.4 et v24.9).
// Par défaut : simple pour une application V1 (fichier local, rien ne se déploie seul), strict pour V2 et V3 (en ligne).
// Réglage : config/accord.json, { "mode": "simple" | "strict", "depotKit": "propriétaire/dépôt" (facultatif) }. Fichier
// protégé : tant qu'il n'est pas validé, il ne vaut rien et le mode est strict.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FICHIER_VERROU, calculerEmpreintes } from './garde-fous.mjs';

export const REGLAGE_ACCORD = 'config/accord.json';
const VARIANTE = 'package.json#variante';
const lireJson = (chemin) => JSON.parse(readFileSync(chemin, 'utf8'));

/** Variante validée : celle du projet si le verrou la couvre ; sinon (avant la v24.10) celle du commit de la dernière validation. */
function varianteValidee(racine, reference) {
  if (VARIANTE in reference)
    return reference[VARIANTE] === calculerEmpreintes(racine)[VARIANTE] ? lireJson(join(racine, 'package.json')).variante : null;
  const git = (...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const commit = git('log', '-1', '--format=%H', '--', FICHIER_VERROU).trim();
  const alors = JSON.parse(git('show', `${commit}:package.json`)).variante;
  const installee = JSON.parse(git('show', `${commit}:.kit/manifeste.json`)).variante;
  return alors === installee ? alors : null;
}

/**
 * La branche principale connue sur GitHub demande-t-elle l'accord strict ? Elle ne peut que durcir le mode : revenir
 * localement à un ancien commit ne ramène pas le mode simple. Sans dépôt distant : non.
 */
function strictSurGithub(racine) {
  const git = (...args) => {
    try {
      return execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return null;
    }
  };
  // Toutes les branches principales connues : une seule en strict suffit. Variante absente (kit brut) : rien à durcir.
  const refs = [git('symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'), 'refs/remotes/origin/main', 'refs/remotes/origin/master'];
  return refs.some((ref) => {
    if (!ref || !git('rev-parse', '--verify', '--quiet', ref)) return false;
    const reglage = git('show', `${ref}:${REGLAGE_ACCORD}`);
    if (reglage !== null) return JSON.parse(reglage).mode !== 'simple';
    const variante = JSON.parse(git('show', `${ref}:package.json`) ?? '{}').variante;
    return variante !== undefined && variante !== 'v1';
  });
}

/** { mode, depotKit } en vigueur ; au moindre doute : strict. */
export function lireAccord(racine) {
  try {
    const local = accordLocal(racine);
    return local.mode === 'simple' && strictSurGithub(racine) ? { ...local, mode: 'strict' } : local;
  } catch {
    return { mode: 'strict', depotKit: null };
  }
}

function accordLocal(racine) {
  const strict = { mode: 'strict', depotKit: null };
  try {
    const reference = lireJson(join(racine, FICHIER_VERROU)).empreintes ?? {};
    if (!existsSync(join(racine, REGLAGE_ACCORD))) {
      if (REGLAGE_ACCORD in reference) return strict; // réglage retiré sans validation
      return { ...strict, mode: varianteValidee(racine, reference) === 'v1' ? 'simple' : 'strict' };
    }
    if (reference[REGLAGE_ACCORD] !== calculerEmpreintes(racine)[REGLAGE_ACCORD]) return strict;
    const { mode, depotKit } = lireJson(join(racine, REGLAGE_ACCORD));
    return {
      mode: mode === 'simple' ? 'simple' : 'strict',
      depotKit: /^[\w.-]+\/[\w.-]+$/.test(depotKit ?? '') ? depotKit : null,
    };
  } catch {
    return strict;
  }
}
