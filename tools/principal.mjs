// Ce module est-il le script lancé (node tools/x.mjs) ou seulement importé (tests, autre outil) ? (v24)
// Comparaison des chemins réels : un projet atteint par un lien symbolique, une jonction ou un lecteur « subst »
// (et /tmp sur macOS) donne un argv[1] différent de import.meta.url. Sans cela, un hook lancé par ce chemin ne
// s'exécutait pas du tout, sans rien dire, et le hook de sécurité laissait tout passer.
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const reel = (chemin) => {
  try {
    return realpathSync(chemin);
  } catch {
    return resolve(chemin); // fichier introuvable : comparaison du chemin tel quel
  }
};

export function estPrincipal(urlModule, argv1 = process.argv[1], plateforme = process.platform) {
  if (!argv1) return false;
  const a = reel(argv1);
  const b = reel(fileURLToPath(urlModule));
  return plateforme === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}
