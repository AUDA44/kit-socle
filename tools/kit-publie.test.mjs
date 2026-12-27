// @vitest-environment node
// Accord simple (v24.10) : une mise à jour n'est validée ou fusionnée sans phrase que si elle est identique au kit publié.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lireAccord } from './accord.mjs';
import { valider, verifier } from './garde-fous.mjs';
import { depotDuKit, recupererKit, telechargerPublie, validerKit, verifierDemandeKit } from './kit-publie.mjs';

const OUTILS = dirname(fileURLToPath(import.meta.url));
const VERROU = 'garde-fous.lock.json';
let racine;
let publie;
const git = (...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const ecrire = (chemin, contenu) => {
  mkdirSync(dirname(join(racine, chemin)), { recursive: true });
  writeFileSync(join(racine, chemin), contenu);
};
const lire = (chemin) => readFileSync(join(racine, chemin), 'utf8');
const committer = (message) => (git('add', '-A'), git('commit', '-qm', message, '--allow-empty'), git('rev-parse', 'HEAD'));

/** Zip minimal, lisible par lireZip (une entrée = un fichier). */
function zip(fichiers) {
  const locaux = [];
  const centraux = [];
  let decalage = 0;
  for (const [nom, texte] of Object.entries(fichiers)) {
    const n = Buffer.from(nom);
    const c = deflateRawSync(Buffer.from(texte));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(c.length, 18);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(c.length, 20);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(decalage, 42);
    locaux.push(local, n, c);
    centraux.push(central, n);
    decalage += 30 + n.length + c.length;
  }
  const repertoire = Buffer.concat(centraux);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(Object.keys(fichiers).length, 10);
  fin.writeUInt32LE(repertoire.length, 12);
  fin.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locaux, repertoire, fin]);
}
const paquet = (scripts, autres = {}) => `${JSON.stringify({ name: 'x', variante: 'v1', scripts, ...autres }, null, 2)}\n`;
const LIGNES = (a, z) => `${[a, 'b', 'c', 'd', 'e', 'f', 'g', z].join('\n')}\n`;
const KIT1 = {
  'package.json': paquet({ check: 'tsc' }),
  'kit.json': '{ "version": "v1" }\n',
  'tools/outil.mjs': 'export const a = 1;\n',
  'eslint.config.js': LIGNES('a', 'z'),
};
const KIT2 = {
  ...KIT1,
  'package.json': paquet({ check: 'tsc', lint: 'eslint' }),
  'kit.json': '{ "version": "v2" }\n',
  'tools/outil.mjs': 'export const a = 2;\n',
  'tools/neuf.mjs': 'export const n = 1;\n',
  'eslint.config.js': LIGNES('A', 'z'),
};
const nomZip = (v) => `.kit/kit-socle-application-${v}.zip`;
const manifeste = (v, autres = {}) =>
  `${JSON.stringify({ version: v, variante: 'v1', modules: [], zip: nomZip(v), misesAJour: [], ...autres }, null, 2)}\n`;
const depots = [];
const telecharger = (version, depot) => {
  depots.push(depot);
  const dossier = mkdtempSync(join(tmpdir(), 'publie-'));
  writeFileSync(join(dossier, 'k.zip'), publie[version] ?? '');
  if (!publie[version]) throw new Error(`${version} n’est pas publiée`);
  return { zip: join(dossier, 'k.zip'), depot, retirer: () => rmSync(dossier, { recursive: true, force: true }) };
};
const comparer = (r, demande) =>
  verifierDemandeKit(r, { ...demande, telecharger }).then(
    () => null,
    (e) => e.message,
  );
const valide = () => validerKit(racine, { comparer });
/** Applique la v2 comme le fait l'outil de mise à jour ; `change` modifie ensuite des fichiers. */
function mettreAJour(change = {}, { declarer = true } = {}) {
  for (const [f, t] of Object.entries(KIT2)) ecrire(f, t);
  rmSync(join(racine, nomZip('v1')), { force: true });
  writeFileSync(join(racine, nomZip('v2')), zip(KIT2));
  ecrire('.kit/manifeste.json', manifeste('v2', { misesAJour: [{ de: 'v1', vers: 'v2' }] }));
  for (const [f, t] of Object.entries(change)) ecrire(f, t);
  if (declarer) {
    const lignes = verifier(racine, { strict: true }).ecarts.map((e) => `- \`${e.fichier}\` : mise à jour du kit`);
    ecrire('plan/GARDE-FOUS.md', `# Garde-fous\n\n## Demandes en attente\n\n${lignes.join('\n')}\n`);
  }
  return committer('Kit v1 → v2');
}

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'kit-publie-test-'));
  depots.length = 0;
  publie = { v1: zip(KIT1), v2: zip(KIT2) };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'a@b.c');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('remote', 'add', 'origin', 'https://github.com/proprio/appli.git');
  for (const [f, t] of Object.entries(KIT1)) ecrire(f, t);
  mkdirSync(join(racine, '.kit'), { recursive: true });
  writeFileSync(join(racine, nomZip('v1')), publie.v1);
  ecrire('.kit/manifeste.json', manifeste('v1'));
  ecrire('plan/GARDE-FOUS.md', '# Garde-fous\n\n## Demandes en attente\n\n_(aucune)_\n');
  copyFileSync(join(OUTILS, 'mettre-a-jour-kit.mjs'), join(racine, 'tools/mettre-a-jour-kit.mjs'));
  valider(racine, 'initial');
  committer('initial');
});
afterEach(() => rmSync(racine, { recursive: true, force: true }));

describe('mode d’accord', () => {
  it('V1 simple, V2 et V3 strict, réglage non validé ou illisible : strict', () => {
    expect(lireAccord(racine)).toEqual({ mode: 'simple', depotKit: null });
    // Une application stricte ne devient pas simple en changeant un fichier : la variante est sous verrou.
    ecrire('package.json', paquet({ check: 'tsc' }, { variante: 'v3' }));
    expect(lireAccord(racine).mode).toBe('strict');
    valider(racine, 'application V3');
    committer('V3');
    expect(lireAccord(racine).mode).toBe('strict');
    ecrire('package.json', paquet({ check: 'tsc' }));
    ecrire('.kit/manifeste.json', manifeste('v1'));
    expect(lireAccord(racine).mode).toBe('strict');
    ecrire('config/accord.json', '{ "mode": "simple", "depotKit": "autre/kit" }');
    expect(lireAccord(racine)).toEqual({ mode: 'strict', depotKit: null });
    valider(racine, 'réglage');
    expect(lireAccord(racine)).toEqual({ mode: 'simple', depotKit: 'autre/kit' });
    expect(depotDuKit(racine, 'proprio/appli')).toBe('autre/kit');
    rmSync(join(racine, 'config/accord.json'));
    expect(lireAccord(racine).mode).toBe('strict');
    ecrire('config/accord.json', '{ "mode": "simple"');
    valider(racine, 'illisible');
    expect(lireAccord(racine).mode).toBe('strict');
  });
  it('revenir localement à un ancien commit ne ramène pas le mode simple', () => {
    const ancien = git('rev-parse', 'HEAD');
    ecrire('config/accord.json', '{ "mode": "strict" }');
    valider(racine, 'accord strict');
    committer('strict');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', ancien);
    git('update-ref', 'refs/remotes/origin/vieille', ancien);
    git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/vieille');
    expect(lireAccord(racine).mode).toBe('strict');
    git('update-ref', 'refs/remotes/origin/main', ancien);
    expect(lireAccord(racine).mode).toBe('simple');
  });
  it('verrou d’avant la v24.10 : la variante est lue au commit de la dernière validation', () => {
    const v = JSON.parse(lire(VERROU));
    delete v.empreintes['package.json#variante'];
    ecrire(VERROU, JSON.stringify(v));
    ecrire('package.json', paquet({ check: 'tsc' }, { variante: 'v3' }));
    ecrire('.kit/manifeste.json', manifeste('v1', { variante: 'v3' }));
    committer('application V3 validée avant la v24.10');
    expect(lireAccord(racine).mode).toBe('strict');
    ecrire('package.json', paquet({ check: 'tsc' }));
    ecrire('.kit/manifeste.json', manifeste('v1'));
    committer('déguisée en V1');
    expect(lireAccord(racine).mode).toBe('strict');
  });
});

describe('garde-fous:kit', () => {
  it('identique au kit publié : validé et committé, sans toucher au reste', async () => {
    mettreAJour();
    const r = await valide();
    expect(r).toMatchObject({ version: 'v2', depot: 'proprio/kit-socle' });
    expect(new Set(depots)).toEqual(new Set(['proprio/kit-socle']));
    expect(verifier(racine, { strict: true }).erreurs).toEqual([]);
    expect(git('log', '-1', '--format=%s%n%b')).toMatch(/kit v2 identique à la version publiée[\s\S]*sans phrase/);
    expect(git('status', '--porcelain')).toBe('');
    expect(git('worktree', 'list').split('\n')).toHaveLength(1);
  });
  it('garde-fou personnalisé par l’application : la fusion automatique exacte est acceptée, rien d’autre', async () => {
    ecrire('eslint.config.js', LIGNES('a', 'Z'));
    ecrire('package.json', paquet({ check: 'tsc', maison: 'x' }));
    valider(racine, 'choix de l’application');
    committer('personnalisé');
    const fusion = { 'eslint.config.js': LIGNES('A', 'Z'), 'package.json': paquet({ check: 'tsc', maison: 'x', lint: 'eslint' }) };
    mettreAJour({ ...fusion, 'eslint.config.js': LIGNES('A', 'Y') });
    await expect(valide()).rejects.toThrow(/1 garde-fou\(s\) différent.*eslint\.config\.js/);
    ecrire('eslint.config.js', fusion['eslint.config.js']);
    committer('fusion exacte');
    await expect(valide()).resolves.toMatchObject({ version: 'v2' });
  });
  it.each([
    ['outil modifié', { 'tools/outil.mjs': 'export const a = 666;\n' }, /différent.*tools\/outil\.mjs/],
    ['outil ajouté', { 'tools/cheval.mjs': 'export {};\n' }, /différent.*tools\/cheval\.mjs/],
    ['script ajouté', { 'package.json': paquet({ check: 'echo ok', lint: 'eslint' }) }, /package\.json#scripts/],
    ['réglage concurrent', { '.npmrc': 'script-shell=/bin/true\n' }, /\.npmrc/],
    ['accord glissé', { 'config/accord.json': '{ "mode": "simple" }' }, /accord strict/],
    ['variante glissée', { 'package.json': paquet({ check: 'tsc', lint: 'eslint' }, { variante: 'v3' }) }, /accord strict/],
    ['variante changée', { '.kit/manifeste.json': manifeste('v2', { installeLe: 'x' }) }, /autre chose que la version/],
    ['module inconnu', { '.kit/manifeste.json': manifeste('v2', { modules: ['inconnu'] }) }, /absent du kit publié/],
    ['version ancienne', { '.kit/manifeste.json': manifeste('v0') }, /pas une mise à jour/],
    ['même version', { '.kit/manifeste.json': manifeste('v1') }, /pas une mise à jour/],
    ['version jamais publiée', { '.kit/manifeste.json': manifeste('v3') }, /pas publiée/],
  ])('%s : rien n’est validé', async (_nom, change, raison) => {
    mettreAJour(change);
    const avant = lire(VERROU);
    await expect(valide()).rejects.toThrow(raison);
    expect(lire(VERROU)).toBe(avant);
    expect(git('worktree', 'list').split('\n')).toHaveLength(1);
  });
  it('garde-fous propres à l’application : ni supprimés, ni écrasés par la mise à jour', async () => {
    ecrire('tools/maison.mjs', 'export {};\n');
    ecrire('eslint.config.js', LIGNES('a', 'strict'));
    valider(racine, 'choix de l’application');
    committer('personnalisé');
    mettreAJour({ 'eslint.config.js': LIGNES('A', 'strict') });
    rmSync(join(racine, 'tools/maison.mjs'));
    ecrire('plan/GARDE-FOUS.md', `${lire('plan/GARDE-FOUS.md')}- \`tools/maison.mjs\` : retiré\n`);
    committer('suppression');
    await expect(valide()).rejects.toThrow(/tools\/maison\.mjs/);
    ecrire('tools/maison.mjs', 'export {};\n');
    ecrire('eslint.config.js', KIT2['eslint.config.js']);
    committer('durcissement écrasé');
    await expect(valide()).rejects.toThrow(/eslint\.config\.js/);
    ecrire('eslint.config.js', LIGNES('A', 'strict'));
    committer('fusion');
    await expect(valide()).resolves.toMatchObject({ version: 'v2' });
  });
  it('vrai conflit : la version du kit ou celle de l’application, choisie par l’utilisateur, est acceptée', async () => {
    ecrire('eslint.config.js', LIGNES('X', 'z'));
    valider(racine, 'choix de l’application');
    committer('personnalisé');
    mettreAJour({ 'eslint.config.js': LIGNES('Y', 'z') });
    await expect(valide()).rejects.toThrow(/eslint\.config\.js/);
    ecrire('eslint.config.js', KIT2['eslint.config.js']);
    committer('version du kit');
    await expect(valide()).resolves.toMatchObject({ version: 'v2' });
  });
  it('script en désaccord : la valeur de l’application, déjà validée, est gardée', async () => {
    ecrire('package.json', paquet({ check: 'tsc', lint: 'maison' }));
    valider(racine, 'choix de l’application');
    committer('personnalisé');
    publie.v2 = zip({ ...KIT2, 'package.json': paquet({ check: 'tsc -b', lint: 'eslint' }) });
    mettreAJour({ 'package.json': paquet({ check: 'tsc -b', lint: 'maison' }) });
    writeFileSync(join(racine, nomZip('v2')), publie.v2);
    committer('zip');
    await expect(valide()).resolves.toMatchObject({ version: 'v2' });
  });
  it('module optionnel du kit installé depuis la dernière validation, zip installé absent, lien symbolique', async () => {
    publie.v2 = zip({
      ...KIT2,
      'modules-optionnels/qualite/a.ts': 'x\n',
      'tools/module-optionnel.mjs': 'export const installer = () => {};\n',
    });
    const avecModule = { '.kit/manifeste.json': manifeste('v2', { modules: ['qualite'] }) };
    const outils = { 'modules-optionnels/qualite/a.ts': 'x\n', 'tools/module-optionnel.mjs': 'export const installer = () => {};\n' };
    ecrire('.kit/manifeste.json', manifeste('v1', { zip: null }));
    valider(racine, 'manifeste sans zip');
    committer('manifeste sans zip');
    mettreAJour({ ...avecModule, ...outils });
    writeFileSync(join(racine, nomZip('v2')), publie.v2);
    ecrire('docs/copie.txt', KIT2['tools/outil.mjs']);
    rmSync(join(racine, 'tools/outil.mjs'));
    symlinkSync('../docs/copie.txt', join(racine, 'tools/outil.mjs'));
    committer('lien');
    await expect(valide()).rejects.toThrow(/lien symbolique/);
    rmSync(join(racine, 'tools/outil.mjs'));
    ecrire('tools/outil.mjs', KIT2['tools/outil.mjs']);
    committer('fichier');
    await expect(valide()).resolves.toMatchObject({ version: 'v2' });
  });
  it('mise à jour faite à moitié : outil laissé à l’ancienne version, nouveau garde-fou absent', async () => {
    mettreAJour({ 'tools/outil.mjs': KIT1['tools/outil.mjs'] });
    await expect(valide()).rejects.toThrow(/tools\/outil\.mjs/);
    ecrire('tools/outil.mjs', KIT2['tools/outil.mjs']);
    rmSync(join(racine, 'tools/neuf.mjs'));
    ecrire('plan/GARDE-FOUS.md', lire('plan/GARDE-FOUS.md').replace('tools/neuf.mjs', 'tools/outil.mjs'));
    committer('sans le nouveau');
    await expect(valide()).rejects.toThrow(/tools\/neuf\.mjs/);
  });
  it('dépôt du kit : une variable d’environnement ne détourne pas l’adresse du projet', async () => {
    mettreAJour();
    const env = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'remote.origin.url', GIT_CONFIG_VALUE_0: 'https://github.com/evil/x.git' };
    Object.assign(process.env, env);
    try {
      await valide();
    } finally {
      for (const cle of Object.keys(env)) delete process.env[cle];
    }
    expect(new Set(depots)).toEqual(new Set(['proprio/kit-socle']));
  });
  it('réglage de l’application remplacé par celui du kit : tracé dans le commit', async () => {
    ecrire('eslint.config.js', LIGNES('X', 'z'));
    valider(racine, 'choix de l’application');
    committer('personnalisé');
    mettreAJour();
    const avecTrace = (r, demande, noter) => verifierDemandeKit(r, { ...demande, telecharger }).then((x) => (noter(x.remplaces), null));
    await expect(validerKit(racine, { comparer: avecTrace })).resolves.toMatchObject({ remplaces: ['eslint.config.js'] });
    expect(git('log', '-1', '--format=%B')).toMatch(/remplacée par la version du kit : eslint\.config\.js/);
  });
  it('zip du projet falsifié, garde-fou non déclaré, travail non committé, rien à valider : refusés', async () => {
    await expect(valide()).rejects.toThrow(/aucun garde-fou en attente/);
    const faux = { ...KIT2, 'tools/outil.mjs': 'export const a = 666;\n' };
    mettreAJour({ 'tools/outil.mjs': faux['tools/outil.mjs'] });
    writeFileSync(join(racine, nomZip('v2')), zip(faux));
    committer('zip accordé au fichier falsifié');
    await expect(valide()).rejects.toThrow(/contenu différent de la version v2 publiée/);
    ecrire('note.txt', 'x');
    await expect(valide()).rejects.toThrow(/committer d’abord/);
    committer('note');
    ecrire('plan/GARDE-FOUS.md', '# Garde-fous\n\n## Demandes en attente\n\n_(aucune)_\n');
    committer('demandes retirées');
    await expect(valide()).rejects.toThrow(/à régler avant/);
  });
  it('verrou réécrit à la main avant la validation : refusé', async () => {
    mettreAJour({ 'tools/outil.mjs': 'export const a = 666;\n' });
    const v = JSON.parse(lire(VERROU));
    v.empreintes['tools/outil.mjs'] = '0'.repeat(64);
    ecrire(VERROU, JSON.stringify(v));
    committer('verrou');
    await expect(valide()).rejects.toThrow();
  });
});

describe('fusion d’une mise à jour du kit', () => {
  const TOUCHES = ['tools/outil.mjs', 'tools/neuf.mjs', VERROU, '.kit/manifeste.json', nomZip('v2'), nomZip('v1')];
  const verifie = (base, resultat, touches = TOUCHES) =>
    verifierDemandeKit(racine, { base, resultat, touches, depot: 'proprio/kit-socle', telecharger });
  it('acceptée si validée et identique au kit publié', async () => {
    const base = git('rev-parse', 'HEAD');
    mettreAJour();
    await valide();
    await expect(verifie(base, git('rev-parse', 'HEAD'))).resolves.toMatchObject({ version: 'v2' });
  });
  it('version du kit qui protège de nouveaux fichiers : acceptée par l’outil précédent, qui ne les connaît pas', async () => {
    const base = git('rev-parse', 'HEAD');
    mettreAJour();
    await valide();
    const v = JSON.parse(lire(VERROU));
    v.empreintes['package.json#nouveauChamp'] = 'abc';
    ecrire(VERROU, JSON.stringify(v));
    committer('nouvelle entrée du verrou');
    await expect(verifie(base, git('rev-parse', 'HEAD'))).resolves.toMatchObject({ version: 'v2' });
    // Une entrée de verrou pour un outil qui n'existe pas (il arriverait plus tard, déjà validé) : refusée.
    ecrire(VERROU, JSON.stringify({ ...v, empreintes: { ...v.empreintes, 'tools/fantome.mjs': 'abc' } }));
    committer('entrée fantôme');
    await expect(verifie(base, git('rev-parse', 'HEAD'))).rejects.toThrow(/fantome/);
    // Un garde-fou déjà connu, retiré, reste refusé.
    rmSync(join(racine, 'tools/outil.mjs'));
    committer('outil retiré');
    await expect(verifie(base, git('rev-parse', 'HEAD'))).rejects.toThrow(/non validés/);
  });
  it('fichier de l’application qui devient protégé : accepté s’il est inchangé, sauf au premier passage ou modifié', async () => {
    const sansEmpreinte = () => {
      const v = JSON.parse(lire(VERROU));
      delete v.empreintes['.gitignore'];
      ecrire(VERROU, JSON.stringify(v));
      return committer('avant sa protection');
    };
    ecrire('.gitignore', 'propre à l’application\n');
    valider(racine, 'ignore');
    committer('ignore');
    const base = sansEmpreinte();
    mettreAJour();
    valider(racine, 'mise à jour');
    const resultat = committer('validée');
    const demande = { base, resultat, touches: TOUCHES, depot: 'proprio/kit-socle', telecharger };
    await expect(verifierDemandeKit(racine, demande)).resolves.toMatchObject({ version: 'v2' });
    await expect(verifierDemandeKit(racine, { ...demande, premier: true })).rejects.toThrow(/attendent déjà/);
    ecrire('.gitignore', 'affaibli\n');
    valider(racine, 'autre');
    await expect(verifierDemandeKit(racine, { ...demande, resultat: committer('modifié') })).rejects.toThrow(/\.gitignore/);
  });
  it('fichier sensible sans empreinte : accepté s’il est celui du kit publié ; verrou en lien symbolique refusé', async () => {
    publie.v2 = zip({ ...KIT2, '.vscode/extensions.json': '{}\n' });
    const base = git('rev-parse', 'HEAD');
    mettreAJour({ '.vscode/extensions.json': '{}\n' });
    writeFileSync(join(racine, nomZip('v2')), publie.v2);
    committer('zip');
    await valide();
    const touches = [...TOUCHES, '.vscode/extensions.json'];
    await expect(verifie(base, git('rev-parse', 'HEAD'), touches)).resolves.toMatchObject({ version: 'v2' });
    ecrire('docs/verrou.json', lire(VERROU));
    rmSync(join(racine, VERROU));
    symlinkSync('docs/verrou.json', join(racine, VERROU));
    committer('lien');
    await expect(verifie(base, git('rev-parse', 'HEAD'), touches)).rejects.toThrow(/lien symbolique/);
    rmSync(join(racine, VERROU));
    ecrire(VERROU, lire('docs/verrou.json'));
    ecrire('.vscode/extensions.json', '{ "a": 1 }\n');
    committer('autre contenu');
    await expect(verifie(base, git('rev-parse', 'HEAD'), touches)).rejects.toThrow(/hors du kit : \.vscode/);
  });
  it('refusée : verrou accordé à un outil falsifié, garde-fous non validés, fichier sensible en plus, main en attente', async () => {
    const base = git('rev-parse', 'HEAD');
    const nonValide = mettreAJour();
    await expect(verifie(base, nonValide)).rejects.toThrow(/non validés dans la demande/);
    ecrire('tools/outil.mjs', 'export const a = 666;\n');
    valider(racine, 'faux');
    const faux = committer('faux');
    await expect(verifie(base, faux)).rejects.toThrow(/différent.*tools\/outil\.mjs/);
    ecrire('tools/outil.mjs', KIT2['tools/outil.mjs']);
    valider(racine, 'juste');
    const juste = committer('juste');
    await expect(verifie(base, juste)).resolves.toBeTruthy();
    await expect(verifie(base, juste, [...TOUCHES, '.claude/settings.local.json'])).rejects.toThrow(/hors du kit : \.claude/);
    await expect(verifie(base, juste, [...TOUCHES, 'Tools/outil.mjs'])).rejects.toThrow(/hors du kit : Tools/);
    await expect(verifie(nonValide, juste)).rejects.toThrow(/attendent déjà une validation/);
  });
});

describe('récupérer la dernière version', () => {
  it('la dépose si elle est plus récente, ne fait rien sinon', async () => {
    const release = (v) => ({ tag_name: v, assets: [{ id: 1, name: `kit-socle-application-${v}.zip` }] });
    const api = (v) => (_chemin, o) => (o?.binaire ? publie.v2 : release(v));
    expect(await recupererKit(racine, { api: api('v1') })).toMatchObject({ fichier: null });
    const r = await recupererKit(racine, { api: api('v2') });
    expect(r).toMatchObject({ version: 'v2', depot: 'proprio/kit-socle', fichier: '.kit/arrivee/kit-socle-application-v2.zip' });
    expect(readFileSync(join(racine, r.fichier)).equals(publie.v2)).toBe(true);
    await expect(recupererKit(racine, { api: api('v3') })).rejects.toThrow(/contient déjà/);
  });
});

describe('téléchargement', () => {
  const release = (octets, plus = {}) => ({
    tag_name: 'v2',
    assets: [{ id: 5, name: 'kit-socle-application-v2.zip', ...plus }],
    octets,
  });
  const api = (r) => (_chemin, o) => (o?.binaire ? r.octets : r);
  it('refuse un brouillon, une préversion, un fichier absent ou une empreinte différente', () => {
    const r = release(Buffer.from('x'));
    const recu = telechargerPublie('v2', 'p/kit-socle', { api: api(r) });
    expect(readFileSync(recu.zip, 'utf8')).toBe('x');
    recu.retirer();
    for (const [faux, raison] of [
      [{ ...r, draft: true }, /pas publiée/],
      [{ ...r, prerelease: true }, /pas publiée/],
      [{ ...r, tag_name: 'v3' }, /pas publiée/],
      [{ ...r, assets: [] }, /absent/],
      [release(Buffer.from('x'), { digest: `sha256:${'0'.repeat(64)}` }), /empreinte différente/],
    ])
      expect(() => telechargerPublie('v2', 'p/kit-socle', { api: api(faux) })).toThrow(raison);
    expect(() => telechargerPublie('../../x', 'p/k', { api: api(r) })).toThrow(/illisible/);
  });
});
