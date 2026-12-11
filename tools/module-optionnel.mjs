// Installe un module optionnel choisi au cadrage (ex. « qualite », question D8) :
//   npm run module-optionnel -- qualite        → copie modules-optionnels/qualite dans src/modules/qualite et l'enregistre
//   npm run module-optionnel -- qualite --maj  → remplace la copie installée par la source protégée (après une mise à jour du kit)
// La copie installée doit rester identique à sa source (contrôlé par npm run garde-fous) : ne pas la modifier à la main.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ajouterModule } from './manifeste-kit.mjs';

export const DOSSIER_SOURCE = 'modules-optionnels';

/** Commentaire placé avant MODULES : prettier ne remet pas le tableau sur une seule ligne. */
export const PRETTIER_IGNORE =
  '// Un module par ligne : chaque nouveau module ajoute une ligne (fusion sans conflit en construction parallèle).\n// prettier-ignore\n';

/**
 * Ajoute l'import et la constante d'un module à src/modules/index.ts (sans doublon). Le tableau MODULES est écrit
 * un module par ligne : ajouter un module n'ajoute que des lignes (v17, construction parallèle).
 */
// Même règle de format que registreParLigne (tools/mettre-a-jour-kit.mjs, mise à jour d'une application).
export function enregistrer(texte, nom, constante) {
  const imp = `import { ${constante} } from './${nom}';`;
  if (texte.includes(imp)) return texte;
  const tableau = /(export const (?:MODULES|modules):[^=]*=\s*\[)([^\]]*)(\];)/;
  const trouve = tableau.exec(texte);
  const elements = trouve
    ? trouve[2]
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean)
    : [];
  if (!trouve || !elements.every((e) => /^(\.\.\.)?[\w$.]+$/.test(e)))
    throw new Error(
      `registre src/modules/index.ts atypique (tableau « export const MODULES: … = [ … ]; » introuvable, ou commentaire ou expression dans la liste) : ajoutez à la main « ${imp} » et « ${constante}, » dans MODULES.`,
    );
  if (!elements.includes(constante)) elements.push(constante);
  const lignes = texte.split('\n');
  const dernierImport = lignes.reduce((n, l, i) => (l.startsWith('import ') ? i : n), -1);
  lignes.splice(dernierImport + 1, 0, imp);
  return lignes
    .join('\n')
    .replace(tableau, (m, debut, contenu, fin) => `${debut}\n${elements.map((e) => `  ${e},`).join('\n')}\n${fin}`)
    .replace(/(^|\n)(export const (?:MODULES|modules):)/, (m, debut, decl, position, texteComplet) =>
      texteComplet.slice(0, position).endsWith('// prettier-ignore') ? m : `${debut}${PRETTIER_IGNORE}${decl}`,
    );
}

export function installer(racine, nom, { maj = false } = {}) {
  const source = join(racine, DOSSIER_SOURCE, nom);
  if (!/^[a-z][a-z0-9-]*$/.test(nom) || !existsSync(source)) {
    const dispo = existsSync(join(racine, DOSSIER_SOURCE)) ? readdirSync(join(racine, DOSSIER_SOURCE)).join(', ') : 'aucun';
    throw new Error(`Module optionnel « ${nom} » inconnu (disponibles : ${dispo}).`);
  }
  const registre = join(racine, 'src', 'modules', 'index.ts');
  if (!existsSync(join(racine, 'src', 'core', 'registry')) || !existsSync(registre))
    throw new Error('Socle absent : installer le module après « node tools/appliquer-variante.mjs v1|v2|v3 ».');
  const cible = join(racine, 'src', 'modules', nom);
  if (existsSync(cible) && !maj) throw new Error(`src/modules/${nom} existe déjà : ajouter --maj pour le remplacer par la source du kit.`);
  const rapport = join(cible, 'data', 'rapport.genere.json');
  const rapportExistant = existsSync(rapport) ? readFileSync(rapport) : null;
  if (existsSync(cible)) rmSync(cible, { recursive: true, force: true });
  cpSync(source, cible, { recursive: true, filter: (f) => !f.endsWith('rapport.genere.json') });
  if (rapportExistant) writeFileSync(rapport, rapportExistant);
  const constante = /export \{ (MODULE_[A-Z_]+) \}/.exec(readFileSync(join(cible, 'index.ts'), 'utf8'))?.[1];
  if (!constante) throw new Error(`modules-optionnels/${nom}/index.ts n'exporte pas de MODULE_… .`);
  writeFileSync(registre, enregistrer(readFileSync(registre, 'utf8'), nom, constante));
  return { cible, constante };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const nom = process.argv.slice(2).find((a) => !a.startsWith('--'));
  try {
    if (!nom) throw new Error('Usage : npm run module-optionnel -- <nom> [--maj]');
    const { constante } = installer('.', nom, { maj: process.argv.includes('--maj') });
    ajouterModule('.', nom);
    try {
      const windows = process.platform === 'win32';
      execFileSync(windows ? 'npx.cmd' : 'npx', ['prettier', '--write', 'src/modules/index.ts'], { stdio: 'ignore', shell: windows });
    } catch {
      console.warn(
        '[module-optionnel] Mise en forme de src/modules/index.ts impossible : lancer « npx prettier --write src/modules/index.ts ».',
      );
    }
    console.log(`[module-optionnel] ${nom} installé dans src/modules/${nom} et enregistré (${constante}).`);
  } catch (e) {
    console.error(`[module-optionnel] ${e.message}`);
    process.exit(1);
  }
}
