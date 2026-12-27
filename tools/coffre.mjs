// Coffre des tickets (v24.9) : là où le hook écrit ce que l'utilisateur a accepté dans le chat (validation des garde-fous,
// autorisation ponctuelle). Hors du projet : un ticket posé dans une copie du dépôt (worktree, sous-dossier) ou ramené par
// git ne vaut rien, puisque seul ce dossier est lu. garde-claude.mjs y interdit toute écriture à l'agent.
import { createHash } from 'node:crypto';
import { mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join, resolve } from 'node:path';

export const NOM_COFFRE = '.kit-socle';

/** Dossier personnel du compte, lu dans le système et non dans HOME, qu'une commande pourrait changer. */
export const racineCoffre = () => join(userInfo().homedir, NOM_COFFRE);

const reel = (chemin) => {
  try {
    return realpathSync.native(resolve(chemin));
  } catch {
    return resolve(chemin);
  }
};

/** Dossier propre à un projet : son chemin réel en décide, une copie ailleurs a le sien. */
export function coffreDe(racine) {
  const chemin = process.platform === 'win32' ? reel(racine).toLowerCase() : reel(racine);
  return join(racineCoffre(), createHash('sha256').update(chemin).digest('hex').slice(0, 24));
}

/**
 * Trace laissée par le hook à chaque message (v24.10) : sans trace récente, cette session ne semble pas capter les phrases, et
 * les outils n'en proposent pas. Information d'affichage seulement : elle n'autorise rien.
 */
const trace = (racine) => join(coffreDe(racine), 'hook-actif');
export const DUREE_TRACE_MS = 24 * 60 * 60 * 1000;
export function laisserTrace(racine) {
  mkdirSync(coffreDe(racine), { recursive: true });
  writeFileSync(trace(racine), '');
}
export function phraseCaptable(racine, maintenant = Date.now()) {
  try {
    return maintenant - statSync(trace(racine)).mtimeMs < DUREE_TRACE_MS;
  } catch {
    return false;
  }
}
