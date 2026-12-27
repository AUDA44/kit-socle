// Résumé des garde-fous en attente de validation (v24.4), lisible sans être développeur : combien de demandes, lesquelles
// sont identiques à la version du kit installée (.kit/manifeste.json), lesquelles en diffèrent (avec le diff), et les
// fichiers sensibles à part (ceux qui règlent les garde-fous eux-mêmes). Montré avant toute validation : dans le chat
// (npm run garde-fous:resume) et dans le workflow GitHub « Valider les garde-fous » (résumé du job et demande de fusion).
//
//   node tools/resume-garde-fous.mjs [--sortie <fichier.md>] [--exiger]   (--exiger : échoue s'il n'y a rien à valider)
//   node tools/resume-garde-fous.mjs --chaine   fichiers de la chaîne de validation en attente et différents du kit (JSON)
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { codeValide } from './code-valide.mjs';
import { phraseCaptable } from './coffre.mjs';
import { demandesEnAttente, etatGardeFous, verifier } from './garde-fous.mjs';
import { estPrincipal } from './principal.mjs';

/** Fichiers qui règlent les garde-fous, l'agent ou l'intégration continue : à regarder en premier. */
export const SENSIBLES = [
  '.claude/settings.json',
  'tools/garde-claude.mjs',
  'tools/garde-fous.mjs',
  'tools/garde-validation.mjs',
  'tools/resume-garde-fous.mjs',
  'tools/garde-fous-github.mjs',
  'tools/code-valide.mjs',
  'tools/mettre-a-jour-kit.mjs',
  'package.json#scripts',
  'package.json#overrides',
  'config/accord.json',
  '.gitignore',
];
export const estSensible = (fichier) => SENSIBLES.includes(fichier) || fichier.startsWith('.github/workflows/');

/**
 * Chaîne de validation elle-même (v24.4) : la phrase dans le chat et la demande de fusion GitHub ne valident un
 * changement de ces fichiers que s'il les rend identiques au kit installé (amorçage de la v24.4, mises à jour). Un écart
 * avec le kit se valide au terminal (npm run garde-fous:valider), avec le code à recopier.
 */
export const CHAINE_VALIDATION = [
  '.claude/settings.json',
  'tools/garde-claude.mjs',
  'tools/garde-fous.mjs',
  'tools/garde-validation.mjs',
  'tools/resume-garde-fous.mjs',
  'tools/garde-fous-github.mjs',
  'tools/principal.mjs',
  'tools/code-valide.mjs',
  'tools/mettre-a-jour-kit.mjs',
  'tools/autorisation.mjs',
  'tools/coffre.mjs',
  'tools/accord.mjs',
  'tools/kit-publie.mjs',
  '.github/workflows/valider-garde-fous.yml',
];

/** Code à recopier dans la phrase de validation : 6 caractères de l'état exact des garde-fous montré dans le résumé. */
export const codeEtat = (racine) => etatGardeFous(racine).slice(0, 6).toUpperCase();

/** Fichiers de la chaîne de validation en attente et différents du kit installé (ou sans référence du kit). */
export async function chaineHorsKit(racine) {
  const reference = await referenceDuKit(racine).catch(() => null);
  try {
    return classer(racine, reference?.dossier ?? null)
      .filter((l) => CHAINE_VALIDATION.includes(l.fichier) && l.comparaison !== 'identique')
      .map((l) => l.fichier);
  } finally {
    if (reference) rmSync(reference.dossier, { recursive: true, force: true });
  }
}

const normaliser = (texte) => texte.replace(/\r\n/g, '\n');

/** Contenu d'un élément protégé (fichier ou champ de package.json) dans un dossier, ou undefined s'il n'existe pas. */
export function contenu(dossier, element) {
  const [fichier, champ] = element.split('#');
  const chemin = join(dossier, fichier);
  if (!existsSync(chemin)) return undefined;
  const texte = normaliser(readFileSync(chemin, 'utf8'));
  if (!champ) return texte;
  try {
    const valeur = JSON.parse(texte)[champ];
    return valeur === undefined ? undefined : `${JSON.stringify(valeur, null, 2)}\n`;
  } catch {
    return undefined;
  }
}

/** Diff lisible (git diff --no-index), limité à 120 lignes. */
function diff(avant, apres, nom) {
  const dossier = join(process.env.RUNNER_TEMP ?? process.env.TMPDIR ?? process.env.TEMP ?? '/tmp', `garde-fous-diff-${process.pid}`);
  const a = `${dossier}-kit`;
  const b = `${dossier}-appli`;
  writeFileSync(a, avant ?? '');
  writeFileSync(b, apres ?? '');
  const r = spawnSync('git', ['diff', '--no-index', '--no-color', '--', a, b], { encoding: 'utf8' });
  rmSync(a, { force: true });
  rmSync(b, { force: true });
  const lignes = (r.stdout ?? '').split('\n').slice(4); // sans l'en-tête technique (chemins temporaires)
  const coupe = lignes.length > 120;
  return `--- kit : ${nom}\n+++ application : ${nom}\n${lignes.slice(0, 120).join('\n')}${coupe ? `\n… (${lignes.length - 120} lignes de plus)` : ''}`;
}

/**
 * Classe les écarts : [{ fichier, nature, raison, sensible, comparaison: 'identique' | 'different' | 'sans-reference', diff }].
 * `referenceKit` : dossier du kit tel qu'il serait installé dans cette application (zip, variante, modules), ou null.
 */
export function classer(racine, referenceKit) {
  const demandes = demandesEnAttente(racine);
  return verifier(racine, { strict: true }).ecarts.map(({ fichier, nature }) => {
    const ligne = { fichier, nature, raison: demandes.get(fichier) ?? null, sensible: estSensible(fichier) };
    if (!referenceKit) return { ...ligne, comparaison: 'sans-reference' };
    const kit = contenu(referenceKit, fichier);
    const appli = contenu(racine, fichier);
    if (kit === appli) return { ...ligne, comparaison: 'identique' };
    return { ...ligne, comparaison: 'different', diff: diff(kit, appli, fichier) };
  });
}

const echapper = (t) => String(t).replace(/\|/g, '\\|');
const NATURE = { ajouté: 'ajouté', modifié: 'modifié', supprimé: 'supprimé' };

/** Résumé en Markdown (GitHub, chat). */
export function rediger(lignes, { version = null, code = null, amorcage = false, zip = null, simple = false, captable = true } = {}) {
  const identiques = lignes.filter((l) => l.comparaison === 'identique');
  const differents = lignes.filter((l) => l.comparaison === 'different');
  const sansRef = lignes.filter((l) => l.comparaison === 'sans-reference');
  const sensibles = lignes.filter((l) => l.sensible);
  const kit = version ? `kit ${version}` : 'kit';
  const statut = (l) =>
    l.comparaison === 'identique'
      ? `🟢 identique au ${kit}`
      : l.comparaison === 'different'
        ? `🔴 différent du ${kit}`
        : '⚪ pas de référence';
  const tableau = (liste) =>
    [
      '| Fichier | Changement | Comparaison | Raison donnée |',
      '|---|---|---|---|',
      ...liste.map(
        (l) =>
          `| \`${echapper(l.fichier)}\` | ${NATURE[l.nature] ?? l.nature} | ${statut(l)} | ${echapper(l.raison ?? '⚠️ non déclaré dans plan/GARDE-FOUS.md')} |`,
      ),
    ].join('\n');
  const morceaux = [
    `# Garde-fous : ${lignes.length} demande(s) en attente`,
    '',
    ...(amorcage
      ? [
          '> ⚠️ **Amorçage (une seule fois)** : cette application n’avait pas encore la validation sans terminal. Ce résumé est produit par les outils arrivés avec la mise à jour, et non par le code de la dernière validation. Après cette validation, le résumé ne tournera plus qu’avec du code validé.',
          '',
        ]
      : []),
    ...(zip ? [`Kit de référence : \`${zip.nom}\` (empreinte ${zip.empreinte}).`, ''] : []),
    '| | Nombre |',
    '|---|---|',
    `| 🟢 Identiques au ${kit} (arrivés avec la mise à jour) | ${identiques.length} |`,
    `| 🔴 Différents du ${kit} (modifiés dans l'application) | ${differents.length} |`,
    ...(sansRef.length ? [`| ⚪ Sans référence du kit | ${sansRef.length} |`] : []),
    `| ⚠️ Dont sensibles (réglages des garde-fous, de l'agent ou de la CI) | ${sensibles.length} |`,
    '',
  ];
  if (sensibles.length) morceaux.push('## ⚠️ Fichiers sensibles : à regarder en premier', '', tableau(sensibles), '');
  if (differents.length) {
    morceaux.push(`## 🔴 Différents du ${kit}`, '', tableau(differents), '');
    for (const l of differents)
      morceaux.push(`<details><summary>Diff : ${l.fichier}</summary>`, '', '```diff', l.diff, '```', '', '</details>', '');
  }
  if (identiques.length)
    morceaux.push(
      `<details><summary>🟢 ${identiques.length} fichier(s) identique(s) au ${kit}</summary>`,
      '',
      tableau(identiques),
      '',
      '</details>',
      '',
    );
  if (sansRef.length) morceaux.push('## ⚪ Sans référence du kit', '', tableau(sansRef), '');
  const phrase = `dans le chat, avec ce seul message : « **je valide les garde-fous ${code} : motif** » (le code ${code} désigne exactement cet état)`;
  const github =
    'par la demande de fusion que prépare le workflow GitHub « Valider les garde-fous » (npm run garde-fous:github, une fois la mise à jour sur la branche principale)';
  if (!code)
    morceaux.push(
      'Valider : fusionner la demande de fusion préparée par ce workflow GitHub « Valider les garde-fous », ou dans le chat avec la phrase et le code donnés par « npm run garde-fous:resume », ou au terminal « npm run garde-fous:valider "motif" ».',
    );
  else if (simple && identiques.length === lignes.length)
    morceaux.push('Valider : npm run garde-fous:kit (comparaison à la version publiée du kit). Rien à demander à l’utilisateur.');
  else if (captable) morceaux.push(`Valider : ${phrase}, ou ${github}, ou au terminal « npm run garde-fous:valider "motif" ».`);
  else
    morceaux.push(
      `Valider : cette session ne semble pas capter les phrases (aucun message vu par le hook dans ce dossier depuis 24 heures), ne pas en proposer. L’utilisateur valide ${github}, dans une session ouverte directement sur le dépôt, ou au terminal « npm run garde-fous:valider "motif" ».`,
    );
  return `${morceaux.join('\n')}\n`;
}

/**
 * Dossier du kit installé (zip du manifeste, avec sa variante et ses modules), ou null. Le kit est préparé par
 * l'outil de mise à jour tel qu'il était à la dernière validation (code-valide.mjs), jamais par une version en
 * attente. `amorcage` : application installée avant la v24.4 (outils de validation absents du code validé).
 */
export async function referenceDuKit(racine) {
  const valide = codeValide(racine, ['tools/mettre-a-jour-kit.mjs', 'tools/garde-validation.mjs']);
  if (valide.erreur) throw new Error(valide.erreur);
  try {
    const amorcage = valide.manquants.includes('tools/garde-validation.mjs');
    if (valide.manquants.includes('tools/mettre-a-jour-kit.mjs')) return null;
    const cheminManifeste = join(racine, '.kit', 'manifeste.json');
    if (!existsSync(cheminManifeste)) return null;
    const manifeste = JSON.parse(readFileSync(cheminManifeste, 'utf8'));
    const zip = manifeste.zip ? join(racine, manifeste.zip) : null;
    if (!zip || !existsSync(zip)) return null;
    const outil = join(valide.dossier, 'tools', 'mettre-a-jour-kit.mjs');
    const { preparer } = await import(pathToFileURL(outil).href);
    const { dossier, version } = await preparer(zip, { variante: manifeste.variante, modules: manifeste.modules ?? [] });
    const empreinte = createHash('sha256').update(readFileSync(zip)).digest('hex').slice(0, 12);
    return { dossier, version: version ?? manifeste.version ?? null, amorcage, zip: { nom: manifeste.zip, empreinte } };
  } finally {
    valide.retirer();
  }
}

if (estPrincipal(import.meta.url)) {
  const racine = process.env.KIT_RACINE ?? resolve(fileURLToPath(import.meta.url), '..', '..');
  const args = process.argv.slice(2);
  if (args.includes('--chaine')) {
    process.stdout.write(`${JSON.stringify(await chaineHorsKit(racine))}\n`);
    process.exit(0);
  }
  const reference = await referenceDuKit(racine).catch(() => null);
  const lignes = classer(racine, reference?.dossier ?? null);
  if (reference) rmSync(reference.dossier, { recursive: true, force: true });
  const texte = lignes.length
    ? rediger(lignes, {
        version: reference?.version,
        code: process.env.GITHUB_ACTIONS === 'true' ? null : codeEtat(racine),
        amorcage: reference?.amorcage ?? false,
        zip: reference?.zip ?? null,
        simple: (await import('./accord.mjs')).lireAccord(racine).mode === 'simple',
        captable: phraseCaptable(racine),
      })
    : '# Garde-fous : aucune demande en attente\n\nRien à valider.\n';
  const sortie = args.includes('--sortie') ? args[args.indexOf('--sortie') + 1] : null;
  if (sortie) writeFileSync(sortie, texte);
  process.stdout.write(texte);
  if (args.includes('--exiger') && lignes.length === 0) process.exit(1);
}
