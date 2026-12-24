// Hook git pre-push (v24.7) : prévient quand l'envoi fera échouer le contrôle GitHub à coup sûr, parce que des garde-fous
// attendent encore la validation de l'utilisateur. Simple avertissement : n'empêche jamais l'envoi, ne valide rien.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { estPrincipal } from './principal.mjs';
import { verifier } from './garde-fous.mjs';

/** Message à afficher avant l'envoi, ou null. */
export function avertissement(racine) {
  if (!existsSync(join(racine, 'garde-fous.lock.json')) || !existsSync(join(racine, '.github', 'workflows', 'qualite.yml'))) return null;
  const { erreurs } = verifier(racine, { strict: true });
  if (!erreurs.length) return null;
  return [
    `[pre-push] ${erreurs.length} garde-fou(s) non validé(s) : le contrôle « Qualité » de GitHub échouera (minutes perdues).`,
    '  Mieux : valider d’abord (npm run garde-fous:resume, puis la phrase dans le chat), et envoyer une seule fois.',
    '  L’envoi continue quand même.',
  ].join('\n');
}

if (estPrincipal(import.meta.url)) {
  try {
    readFileSync(0); // git écrit les références sur l'entrée : la lire évite une erreur d'écriture côté git
  } catch {
    // entrée fermée : sans effet
  }
  try {
    const texte = avertissement(process.cwd());
    if (texte) console.error(texte);
  } catch (e) {
    console.error(`[pre-push] Vérification impossible (${e instanceof Error ? e.message : e}) : l’envoi continue.`);
  }
  process.exit(0);
}
