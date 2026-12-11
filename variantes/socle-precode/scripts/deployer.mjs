// Déploiement à la demande : npm run deployer [-- --essai | --retour | --oui]. Voir docs/socle/DEPLOIEMENT.md.
// À lancer par un humain (ou par le bouton GitHub confirmé) ; un agent ne lance que l'essai à blanc (--essai).
import { deployer, lireEnv, lireOptions } from '../tools/deploiement.mjs';
import { cible } from '../tools/deploiement-cible.mjs';

let options;
try {
  options = lireOptions(process.argv.slice(2));
} catch (e) {
  console.error(`[deployer] ${e.message}`);
  process.exit(1);
}
process.exitCode = await deployer({ cible, options, env: { ...lireEnv('.env.local'), ...process.env } });
