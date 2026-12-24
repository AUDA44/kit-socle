// Contrôles optionnels choisis au cadrage (package.json « controles », champ protégé) :
//   performance : "lot" (à chaque fin de lot) | "demande" (npm run perf) | "jamais"
//   mutation    : "lot" | "finition" (Z01, npm run check:finition) | "demande" (npm run mutation, par défaut)
//   node tools/controles-lot.mjs --lot | --finition
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const { controles = {} } = JSON.parse(readFileSync('package.json', 'utf8'));
const moment = process.argv.includes('--finition') ? 'finition' : 'lot';
const performance = controles.performance ?? 'demande';
const mutation = controles.mutation ?? 'demande';

function fichiersDomaine(dossier = 'src') {
  if (!existsSync(dossier)) return 0;
  return readdirSync(dossier).reduce((n, nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return n + fichiersDomaine(chemin);
    return n + (/[\\/]domain[\\/]/.test(chemin) && /\.ts$/.test(nom) && !/\.test\.ts$/.test(nom) ? 1 : 0);
  }, 0);
}
const lancer = (commande) => execSync(commande, { stdio: 'inherit' });

if (performance === 'lot' || (moment === 'finition' && performance !== 'jamais')) {
  console.log("[controles] Performance à l'exécution…");
  lancer('npx playwright test --project=perf --workers=1');
} else console.log(`[controles] Performance : « ${performance} » (npm run perf pour la lancer).`);

if (mutation === 'lot' || (moment === 'finition' && mutation === 'finition')) {
  if (fichiersDomaine() === 0) console.log("[controles] Mutation : aucun fichier domain/ à muter pour l'instant.");
  else {
    console.log('[controles] Mutation testing des règles métier…');
    lancer('npx stryker run');
  }
} else console.log(`[controles] Mutation : « ${mutation} » (npm run mutation pour la lancer).`);
