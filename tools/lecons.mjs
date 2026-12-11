// Leçons tirées du terrain (v23) : lit `plan/LECONS.md` (une section par skill, une ligne par leçon) et exporte les seules
// règles vers `reports/lecons-<date>.json`, à déposer dans le dépôt du kit pour améliorer les skills.
//   npm run lecons:exporter            export (le contexte de chaque leçon reste dans l'application)
// Une ligne qui ressemble à une donnée (adresse e-mail, lien, long nombre) est écartée de l'export et signalée.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FICHIER_LECONS = 'plan/LECONS.md';
const LIGNE = /^- (\d{4}-\d{2}-\d{2}) · ([^·]+?)(?: · (.*))?$/;
const SUSPECT = [
  [/[\w.+-]+@[\w-]+\.[\w.]+/, 'adresse e-mail'],
  [/https?:\/\//i, 'lien'],
  [/\d{6,}/, 'long nombre'],
  [/\d{2}(?:[ .-]\d{2}){3,}/, 'numéro (téléphone ?)'],
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,}/, 'IBAN'],
  [/\b(?:M\.|Mme|Mlle|SARL|SAS|SASU|SA|EURL|SCI)\s+[A-ZÉ]/, 'nom de personne ou de société'],
];

/**
 * Leçons de `plan/LECONS.md` : `{ skill, date, regle, contexte }`, dans l'ordre du fichier. Les lignes de liste qui ne
 * suivent pas le format sont rendues à part (`malformees`) ; les blocs de code sont ignorés.
 */
export function lireLecons(texte, malformees = []) {
  const lecons = [];
  let skill = null;
  let dansCode = false;
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim();
    if (ligne.startsWith('```')) dansCode = !dansCode;
    if (dansCode || ligne.startsWith('```')) continue;
    const titre = /^## (.+)$/.exec(ligne);
    if (titre) skill = titre[1].trim();
    const m = LIGNE.exec(ligne);
    if (m && skill) lecons.push({ skill, date: m[1], regle: m[2].trim(), contexte: (m[3] ?? '').trim() });
    else if (/^[-*] /.test(ligne)) malformees.push(ligne);
  }
  return lecons;
}

/** Export : règles seulement, sans contexte ; écarte et signale ce qui ressemble à une donnée. */
export function exporter(lecons, { kit = null, aujourdhui }) {
  const gardees = [];
  const ecartees = [];
  for (const l of lecons) {
    const motif = SUSPECT.find(([re]) => re.test(l.regle));
    if (motif) ecartees.push({ ...l, raison: motif[1] });
    else gardees.push({ skill: l.skill, date: l.date, regle: l.regle });
  }
  return { export: { format: 1, kit, exporteLe: aujourdhui, lecons: gardees }, ecartees };
}

export function principal(racine = process.cwd(), aujourdhui = new Date().toISOString().slice(0, 10)) {
  const chemin = join(racine, FICHIER_LECONS);
  if (!existsSync(chemin)) {
    console.log(`[lecons] ${FICHIER_LECONS} absent : rien à exporter.`);
    return 0;
  }
  const manifeste = join(racine, '.kit', 'manifeste.json');
  const kit = existsSync(manifeste) ? (JSON.parse(readFileSync(manifeste, 'utf8')).version ?? null) : null;
  const malformees = [];
  const { export: sortie, ecartees } = exporter(lireLecons(readFileSync(chemin, 'utf8'), malformees), { kit, aujourdhui });
  for (const l of malformees)
    console.log(`[lecons] ligne ignorée (format attendu « - AAAA-MM-JJ · règle · contexte ») : ${l.slice(0, 60)}`);
  for (const e of ecartees) console.log(`[lecons] écartée (${e.raison}) : ${e.skill}, ${e.date}. Reformulez-la en règle générale.`);
  if (sortie.lecons.length === 0) {
    console.log('[lecons] Aucune leçon à exporter.');
    return 0;
  }
  mkdirSync(join(racine, 'reports'), { recursive: true });
  const fichier = `reports/lecons-${aujourdhui}.json`;
  writeFileSync(join(racine, fichier), `${JSON.stringify(sortie, null, 2)}\n`);
  console.log(
    `[lecons] ${sortie.lecons.length} leçon(s) exportée(s) dans ${fichier} (règles seulement). Relisez le fichier, puis déposez-le dans le dépôt du kit (retours/lecons/).`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(principal());
