// Adaptation v18. Code : un conflit posé par l'outil de mise à jour d'avant la v18 sur un fichier dont les deux versions ne
// diffèrent que par des commentaires (composants rapatriés d'une application et nettoyés) est résolu ici, avec la version du
// kit ; tout autre conflit reste à arbitrer. Le reste : notes pour l'utilisateur.
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { memeCode } from '../mettre-a-jour-kit.mjs';

function fichiersKit(dossier, racine = dossier, out = []) {
  if (!existsSync(dossier)) return out;
  for (const e of readdirSync(dossier)) {
    const p = join(dossier, e);
    if (statSync(p).isDirectory()) fichiersKit(p, racine, out);
    else if (e.endsWith('.kit')) out.push(relative(racine, p).split(sep).join('/').slice(0, -'.kit'.length));
  }
  return out;
}

function nettoyer(dossier, racineConflits) {
  for (let d = dossier; d.startsWith(racineConflits); d = dirname(d)) {
    if (!existsSync(d) || readdirSync(d).length) return;
    rmSync(d, { recursive: true, force: true });
  }
}

/** Bloc DATE_DEMO ajouté par le kit v18 en fin de src/demo/amorcage.ts (commentaire compris). */
const DATE_DEMO_KIT =
  /\n*\/\*\*\n \* Date de référence de la démonstration : `null` \(défaut du kit\)[\s\S]*?\*\/\nexport const DATE_DEMO: string \| null = null;\n?/;

/**
 * Une application qui déclarait déjà sa propre DATE_DEMO (données de démonstration datées fixe) reçoit, à la fusion,
 * la déclaration par défaut du kit en plus : la seconde est retirée, celle de l'application reste.
 */
export function retirerDateDemoEnDouble(texte) {
  const declarations = texte.match(/^export const DATE_DEMO\b/gm) ?? [];
  if (declarations.length < 2 || !DATE_DEMO_KIT.test(texte)) return null;
  return `${texte.replace(DATE_DEMO_KIT, '\n').replace(/\n+$/, '')}\n`;
}

export async function migrer({ racine, journal }) {
  const amorcage = join(racine, 'src', 'demo', 'amorcage.ts');
  if (existsSync(amorcage)) {
    const corrige = retirerDateDemoEnDouble(readFileSync(amorcage, 'utf8'));
    if (corrige) {
      writeFileSync(amorcage, corrige);
      journal('src/demo/amorcage.ts : DATE_DEMO de l’application gardée, déclaration par défaut du kit retirée (elle était en double).');
    }
  }
  const conflits = join(racine, '.kit', 'conflits');
  const resolus = [];
  for (const chemin of fichiersKit(conflits)) {
    const local = join(racine, chemin);
    const kit = join(conflits, `${chemin}.kit`);
    if (!existsSync(local)) continue;
    const versionKit = readFileSync(kit, 'utf8');
    if (!memeCode(chemin, readFileSync(local, 'utf8'), versionKit)) continue;
    writeFileSync(local, versionKit);
    rmSync(kit, { force: true });
    rmSync(join(conflits, `${chemin}.fusion`), { force: true });
    nettoyer(dirname(kit), conflits);
    resolus.push(chemin);
  }
  if (resolus.length)
    journal(
      `${resolus.length} conflit(s) résolu(s) avec la version du kit (seuls des commentaires différaient : rien à arbitrer pour ces fichiers, ignorer l’étape « Arbitrer » pour eux) : ${resolus.join(', ')}.`,
    );
  journal(
    'nouveaux composants du socle (Gantt, GrilleCharge, FeuilleTemps, Onglets, ZoneTexte, Meteo, ListeAlertes) : une copie locale de l’un d’eux dans src/core peut être remplacée par celle du kit.',
  );
  journal(
    'captures de référence à mettre à jour (npm run captures:maj) après vérification : en-tête de page, menu et tableaux ont un peu changé.',
  );
  journal('cloner l’application : npm run kit:cloner (docs/socle/CLONER-APPLICATION.md).');
}
