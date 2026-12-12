// Code de la dernière validation des garde-fous (v24.4). Le résumé montré avant la phrase de validation et le contrôle
// de la chaîne de validation ne doivent pas dépendre d'outils en attente de validation : un outil modifié pourrait
// afficher « identique au kit » alors que c'est faux. Ce module extrait de git, au commit qui a enregistré la référence
// actuelle (garde-fous.lock.json), les fichiers demandés, vérifie leur empreinte contre cette référence et les copie
// dans un dossier temporaire d'où ils sont exécutés.
//
// Amorçage : un fichier absent de ce commit (application installée avant la v24.4) est signalé dans `manquants` ;
// l'appelant décide (exception unique, signalée dans le résumé).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';

const VERROU = 'garde-fous.lock.json';
const empreinte = (texte) => createHash('sha256').update(texte.replace(/\r\n/g, '\n'), 'utf8').digest('hex');
const git = (racine, args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** Imports relatifs (« from './x.mjs' », « import('./x.mjs') ») d'un fichier JavaScript. */
export function importsRelatifs(texte) {
  const trouves = new Set();
  for (const m of texte.matchAll(/(?:from\s+|import\s*\(\s*)['"](\.\.?\/[^'"]+)['"]/g)) trouves.add(m[1]);
  return [...trouves];
}

/**
 * Extrait les fichiers demandés (et leurs imports relatifs) tels qu'ils étaient à la dernière validation.
 * Rend { commit, dossier, manquants, retirer() } ou { erreur }.
 */
export function codeValide(racine, fichiers) {
  if (!existsSync(join(racine, '.git'))) return { erreur: 'pas de dépôt git : impossible de retrouver le code validé.' };
  let commit;
  try {
    commit = git(racine, ['log', '-1', '--format=%H', '--', VERROU]).trim();
  } catch {
    commit = '';
  }
  if (!commit) return { erreur: `${VERROU} n'a jamais été committé : impossible de retrouver le code validé.` };
  let verrouCommit;
  try {
    verrouCommit = git(racine, ['show', `${commit}:${VERROU}`]);
  } catch {
    return { erreur: `${VERROU} illisible au commit ${commit.slice(0, 7)}.` };
  }
  const actuel = existsSync(join(racine, VERROU)) ? readFileSync(join(racine, VERROU), 'utf8') : '';
  if (empreinte(actuel) !== empreinte(verrouCommit))
    return { erreur: `${VERROU} a changé depuis son dernier commit : la référence ne vient pas d'une validation.` };
  const empreintes = JSON.parse(verrouCommit).empreintes ?? {};
  const dossier = mkdtempSync(join(tmpdir(), 'garde-fous-valide-'));
  const retirer = () => rmSync(dossier, { recursive: true, force: true });
  const manquants = [];
  const faits = new Set();
  const file = [...fichiers];
  while (file.length) {
    const f = file.shift();
    if (faits.has(f)) continue;
    faits.add(f);
    let texte;
    try {
      texte = git(racine, ['show', `${commit}:${f}`]);
    } catch {
      manquants.push(f);
      continue;
    }
    if (empreintes[f] !== empreinte(texte)) {
      retirer();
      return { erreur: `${f} au commit ${commit.slice(0, 7)} ne correspond pas à la référence validée.` };
    }
    const chemin = join(dossier, f);
    mkdirSync(dirname(chemin), { recursive: true });
    writeFileSync(chemin, texte);
    if (/\.[cm]?js$/.test(f)) for (const i of importsRelatifs(texte)) file.push(posix.normalize(posix.join(posix.dirname(f), i)));
  }
  return { commit, dossier, manquants, retirer };
}
