// Adaptation v14 (modèles des agents au choix) : l'agent « Constructeur Opus » disparaît. Une application qui l'avait
// choisi au cadrage (D02 « full Opus ») garde ce choix en passant le Constructeur sur Opus.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export async function migrer({ racine, journal }) {
  const decisions = join(racine, 'docs', 'DECISIONS.md');
  if (existsSync(decisions) && /full Opus/i.test(readFileSync(decisions, 'utf8')))
    journal(
      'construction « full Opus » choisie au cadrage : lancer « npm run modeles -- --appliquer constructeur=opus-5-5 --confirmer » (le Constructeur sur Opus réalise aussi les tâches Expert).',
    );
  journal(
    'nouvelle question M (modèles des agents) : « npm run modeles » montre les modèles en place ; à revoir avec l’utilisateur si besoin.',
  );
}
