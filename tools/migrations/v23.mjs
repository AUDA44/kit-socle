// Adaptation v23 (leçons tirées du terrain) : `plan/LECONS.md` appartient à l'application, la mise à jour ne le touche
// donc jamais ; il est seulement créé, depuis le modèle du kit, quand l'application n'en a pas encore.
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function migrer({ racine, journal }) {
  const cible = join(racine, 'plan', 'LECONS.md');
  if (existsSync(cible)) return;
  const modele = fileURLToPath(new URL('../../plan/LECONS.md', import.meta.url));
  if (!existsSync(modele) || !existsSync(join(racine, 'plan'))) return;
  copyFileSync(modele, cible);
  journal(
    'plan/LECONS.md créé : les pièges trouvés par le Relecteur et l’Expert y sont notés par skill, puis exportés vers le kit avec npm run lecons:exporter.',
  );
}
