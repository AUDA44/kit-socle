// Adaptation v17 (construction parallèle, en option). L'application reste en construction séquentielle tant que
// « construction.parallele » n'est pas dans package.json.
//
// Seule adaptation du code : le registre des modules (src/modules/index.ts) s'écrit désormais un module par ligne.
// L'outil de mise à jour v17 le fait avant la fusion ; l'outil v16 (celui des applications en v16) ne le sait pas et
// pose un conflit sur ce fichier. Il est résolu ici quand la version du kit n'apporte que ce nouveau format : le
// registre de l'application est réécrit un module par ligne, et les fichiers du conflit sont retirés.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { REGISTRE, registreParLigne } from '../mettre-a-jour-kit.mjs';

const lignesUtiles = (texte) =>
  texte
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Retire les dossiers vides de `.kit/conflits/`, du plus profond jusqu'à `.kit/conflits` lui-même. */
function nettoyer(dossier, racineConflits) {
  for (let d = dossier; d.startsWith(racineConflits); d = dirname(d)) {
    if (!existsSync(d) || readdirSync(d).length) return;
    rmSync(d, { recursive: true, force: true });
  }
}

export async function migrer({ racine, journal }) {
  const conflits = join(racine, '.kit', 'conflits');
  const kit = join(conflits, `${REGISTRE}.kit`);
  const local = join(racine, REGISTRE);
  if (existsSync(kit) && existsSync(local)) {
    const reecrit = registreParLigne(readFileSync(local, 'utf8'));
    const duKit = new Set(lignesUtiles(readFileSync(kit, 'utf8')));
    const presentes = new Set(lignesUtiles(reecrit));
    // Seules différences admises : les modules de l'application (import et ligne du tableau). Tout autre écart avec la
    // version du kit (ligne retirée ou changée par une version ultérieure) reste un vrai conflit, à arbitrer.
    const enregistrement = (l) => /^import \{ [\w$]+ \} from '\.\/[\w./-]+';$/.test(l) || /^(\.\.\.)?[\w$.]+,$/.test(l);
    if ([...duKit].every((l) => presentes.has(l)) && [...presentes].every((l) => duKit.has(l) || enregistrement(l))) {
      writeFileSync(local, reecrit);
      rmSync(kit, { force: true });
      rmSync(join(conflits, `${REGISTRE}.fusion`), { force: true });
      nettoyer(dirname(kit), conflits);
      journal(
        `${REGISTRE} réécrit un module par ligne (conflit de format résolu : rien à arbitrer pour ce fichier : ignorer l’étape « Arbitrer » pour lui, ni --garder ni --prendre).`,
      );
    }
  }
  journal(
    'construction parallèle disponible (Claude Code et claude.ai) : « npm run plan:vagues » montre si elle servirait ; pour l’activer, la demander à l’IA (D02 et package.json « construction.parallele »). Sinon rien ne change.',
  );
}
