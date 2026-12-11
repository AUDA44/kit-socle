// Applique la variante d'hébergement choisie au cadrage : node tools/appliquer-variante.mjs v1|v2|v3
// 1. copie le socle précodé commun (variantes/socle-precode) puis les fichiers de variantes/<variante>/ à la racine
// 2. ajoute les dépendances, scripts, CSP et budget de variante.json dans package.json
// 3. écrit .env.example si la variante en a besoin
// 4. note la variante dans plan/PROGRESS.md et docs/DECISIONS.md (si présents)
// 4 bis. écrit le manifeste du kit (.kit/manifeste.json : version, variante) et range le zip du kit dans .kit/
// 5. supprime le dossier variantes/ (les autres variantes ne servent plus), génère docs/conformite/, revalide le verrou
// 6. dans un dépôt git : committe le tout (« Variante … appliquée ») ; le hook refuserait sinon le verrou au commit suivant
// Une seule application : refusée si le socle est déjà en place (src/core/storage) ou si le socle précodé manque.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { genererDocuments } from './conformite.mjs';
import { valider, verifier } from './garde-fous.mjs';
import { creerManifeste } from './manifeste-kit.mjs';

const DOSSIERS = { v1: 'v1-local', v2: 'v2-serveur', v3: 'v3-supabase' };
const choix = (process.argv[2] ?? '').toLowerCase().replace(/^v?/, 'v');
const dossier = DOSSIERS[choix];
if (!dossier) {
  console.error('Usage : node tools/appliquer-variante.mjs v1|v2|v3');
  process.exit(1);
}
const source = join('variantes', dossier);
if (existsSync(join('src', 'core', 'storage')) || !existsSync(join('variantes', 'socle-precode'))) {
  console.error('[variante] Variante déjà appliquée (socle en place) : une seule application par projet (voir docs/DECISIONS.md).');
  process.exit(1);
}
// La nouvelle référence du verrou ne doit contenir que la variante : tout garde-fou modifié avant (sans validation
// humaine) bloque l'application, sinon il serait validé et committé en silence.
const etat = verifier(process.cwd(), { strict: true });
if (etat.erreurs.length > 0) {
  console.error('[variante] Des garde-fous ont changé sans validation humaine ; corrigez-les avant d’appliquer la variante :');
  for (const e of etat.erreurs) console.error(`  - ${e}`);
  process.exit(1);
}
if (!existsSync(source)) {
  console.error(`Dossier ${source} introuvable : la variante a peut-être déjà été appliquée (voir docs/DECISIONS.md).`);
  process.exit(1);
}
const conf = JSON.parse(readFileSync(join(source, 'variante.json'), 'utf8'));

// 1. Copie du socle précodé commun (variantes/socle-precode), puis des fichiers propres à la variante (sauf variante.json),
//    qui remplacent ceux du tronc commun quand ils portent le même nom (accès aux données, démarrage).
const commun = join('variantes', 'socle-precode');
cpSync(commun, '.', { recursive: true, force: true });
for (const nom of readdirSync(source)) {
  if (nom === 'variante.json') continue;
  cpSync(join(source, nom), nom, { recursive: true, force: true });
}

// 2. package.json
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.dependencies = trier({ ...pkg.dependencies, ...conf.dependencies });
pkg.devDependencies = trier({ ...pkg.devDependencies, ...conf.devDependencies });
pkg.scripts = { ...pkg.scripts, ...conf.scripts };
pkg.variante = conf.id;
if (conf.csp) pkg.csp = conf.csp; // connexions autorisées par la politique de sécurité du fichier livré
if (conf.budget) pkg.budget = { ...pkg.budget, ...conf.budget }; // taille maximale du fichier livré (socle précodé V1 : Excel, éditeur JSON)
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');

// 3. .env.example
if (conf.env) writeFileSync('.env.example', conf.env);

// 4. Traces
const ligne = `Variante d'hébergement : **${conf.nom}** (appliquée le ${new Date().toISOString().slice(0, 10)})`;
if (existsSync('plan/PROGRESS.md')) {
  const p = readFileSync('plan/PROGRESS.md', 'utf8');
  if (!p.includes("Variante d'hébergement")) writeFileSync('plan/PROGRESS.md', p.replace(/\n/, `\n\n${ligne}\n`));
}
if (existsSync('docs/DECISIONS.md')) {
  const d = readFileSync('docs/DECISIONS.md', 'utf8');
  if (!d.includes("Variante d'hébergement")) writeFileSync('docs/DECISIONS.md', d.trimEnd() + `\n\n- ${ligne}\n`);
}

// 4 bis. Manifeste du kit : référence pour les mises à jour (npm run kit:mettre-a-jour).
const manifeste = creerManifeste('.', { variante: conf.id });
if (!manifeste.zip)
  console.warn('[variante] Zip du kit introuvable à la racine : la première mise à jour du kit demandera ce zip (--ancien).');

// 5. Nettoyage
rmSync('variantes', { recursive: true, force: true });
// Documents de conformité (D6) à partir de src/conformite.json, apporté par le socle précodé.
genererDocuments();
// Les dépendances, scripts et la CSP de la variante deviennent la nouvelle référence des garde-fous (une seule fois).
valider(process.cwd(), `variante ${conf.id} appliquée au cadrage`);

// 6. Commit de l'application de la variante : nouvelle référence du verrou (GARDE_FOUS_VALIDE=1). Le hook est sauté pour
//    ce seul commit technique : les dépendances de la variante ne sont pas encore installées (npm install vient ensuite).
if (existsSync('.git')) {
  try {
    execFileSync('git', ['add', '-A'], { stdio: 'ignore' });
    // Hook sauté pour ce commit : la recherche de secrets est faite ici quand l'outil est déjà installé.
    const secretlint = join('node_modules', '.bin', process.platform === 'win32' ? 'secretlint.cmd' : 'secretlint');
    if (existsSync(secretlint)) {
      const indexes = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], { encoding: 'utf8' })
        .split('\0')
        .filter(Boolean);
      try {
        if (indexes.length) execFileSync(secretlint, indexes, { stdio: 'inherit', shell: process.platform === 'win32' });
      } catch (erreur) {
        console.error(
          erreur.status === 1
            ? '[variante] Secret potentiel dans les fichiers à committer (voir ci-dessus) : retirez-le.'
            : `[variante] La recherche de secrets n'a pas pu s'exécuter (${erreur.message}).`,
        );
        console.error(
          '  Ensuite, dans un terminal : npm run garde-fous:valider "variante appliquée" (enregistre et committe le verrou),\n' +
            '  puis git add -A et git commit pour le reste.',
        );
        process.exit(1);
      }
    }
    execFileSync('git', ['commit', '--no-verify', '-q', '-m', `Variante appliquée : ${conf.nom}`], {
      stdio: 'ignore',
      env: { ...process.env, GARDE_FOUS_VALIDE: '1' },
    });
    console.log(`[variante] Commit « Variante appliquée : ${conf.nom} » créé.`);
  } catch {
    console.warn(
      '[variante] Commit automatique impossible (identité git absente ?). Dans un terminal : git config user.name "Votre nom",\n' +
        '  git config user.email "vous@exemple.fr", puis npm run garde-fous:valider "variante appliquée" (enregistre le verrou),\n' +
        '  puis git add -A et git commit pour le reste.',
    );
  }
}
console.log(`[variante] ${conf.nom} appliquée. Étapes suivantes : npm install puis npm run check.`);

function trier(o) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
}
