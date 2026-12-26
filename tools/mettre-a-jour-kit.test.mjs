// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ajouterModule, creerManifeste, lireManifeste } from './manifeste-kit.mjs';
import {
  classer,
  comparerVersions,
  declarerGardeFous,
  sansBlocEnDouble,
  sansImportsEnDouble,
  estSuivi,
  fusionnerJson,
  lireZip,
  dependancesChangent,
  finaliser,
  principal,
  REGISTRE,
  memeCode,
  registreParLigne,
  VERSION_MINIMALE,
} from './mettre-a-jour-kit.mjs';
import { renommerRoles } from './migrations/v13.mjs';
import { migrer as migrerV17 } from './migrations/v17.mjs';
import { migrer as migrerV18 } from './migrations/v18.mjs';
import { ajouterRoleQualite } from './migrations/v21.mjs';
import { extraireValeurs, migrer as migrerV19, texteParametres } from './migrations/v19.mjs';

/** Tests de la migration v19 : dans le dépôt du kit seulement (sources du socle dans variantes/). */
const SOURCES_DU_KIT = existsSync(new URL('../variantes/socle-precode/src/parametres.ts', import.meta.url));

/** Zip minimal (deflate) pour les tests : { chemin: texte }. */
function zip(fichiers) {
  const locaux = [];
  const centraux = [];
  let decalage = 0;
  const entrees = Object.entries(fichiers);
  for (const [nom, texte] of entrees) {
    const donnees = Buffer.from(texte);
    const comprime = deflateRawSync(donnees);
    const n = Buffer.from(nom);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0);
    l.writeUInt16LE(8, 8);
    l.writeUInt32LE(comprime.length, 18);
    l.writeUInt32LE(donnees.length, 22);
    l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(comprime.length, 20);
    c.writeUInt32LE(donnees.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(decalage, 42);
    locaux.push(l, n, comprime);
    centraux.push(c, n);
    decalage += 30 + n.length + comprime.length;
  }
  const central = Buffer.concat(centraux);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entrees.length, 8);
  fin.writeUInt16LE(entrees.length, 10);
  fin.writeUInt32LE(central.length, 12);
  fin.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locaux, central, fin]);
}

const dossiers = [];
const temporaire = () => {
  const d = mkdtempSync(join(tmpdir(), 'maj-kit-test-'));
  dossiers.push(d);
  return d;
};
const ecrire = (racine, fichiers) => {
  for (const [chemin, texte] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(racine, chemin)), { recursive: true });
    writeFileSync(join(racine, chemin), texte);
  }
};
const lire = (racine, chemin) => readFileSync(join(racine, chemin), 'utf8');
const git = (racine, ...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8' });
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('npm install après mise à jour (v24.4)', () => {
  const pkg = (o) => JSON.stringify({ name: 'appli', scripts: { a: 'x' }, ...o });
  it('versions forcées (overrides) changées : npm install, même si les dépendances sont identiques', () => {
    const avant = pkg({ dependencies: { exceljs: '4.4.0' }, overrides: { uuid: '8.3.2' } });
    expect(dependancesChangent(avant, pkg({ dependencies: { exceljs: '4.4.0' }, overrides: { uuid: '11.1.1' } }))).toBe(true);
    expect(dependancesChangent(avant, pkg({ dependencies: { exceljs: '4.4.0' }, overrides: { uuid: '8.3.2', qs: '6.16.1' } }))).toBe(true);
    expect(dependancesChangent(avant, pkg({ dependencies: { exceljs: '4.4.0' } }))).toBe(true);
  });
  it('rien de changé hors scripts et ordre des clés : pas de npm install', () => {
    const avant = pkg({ dependencies: { b: '1', a: '2' }, overrides: { y: '1', x: { z: '2' } } });
    const apres = JSON.stringify({
      name: 'appli',
      scripts: { a: 'autre' },
      dependencies: { a: '2', b: '1' },
      overrides: { x: { z: '2' }, y: '1' },
    });
    expect(dependancesChangent(avant, Buffer.from(apres))).toBe(false);
    expect(dependancesChangent(undefined, apres)).toBe(true);
  });
});

describe('zip et versions', () => {
  it('lit un zip, retire un dossier de premier niveau et refuse un chemin dangereux', () => {
    const f = lireZip(zip({ 'package.json': '{}', 'src/a.ts': 'a' }));
    expect(f.get('src/a.ts').toString()).toBe('a');
    const enveloppe = lireZip(zip({ 'kit/package.json': '{}', 'kit/src/a.ts': 'a' }));
    expect([...enveloppe.keys()]).toEqual(['package.json', 'src/a.ts']);
    expect(() => lireZip(zip({ '../evasion.txt': 'x' }))).toThrow(/chemin dangereux/);
    expect(() => lireZip(Buffer.from('pas un zip'))).toThrow(/zip illisible/);
  });

  it('compare les versions du kit', () => {
    expect(comparerVersions('v12.2', 'v13')).toBeLessThan(0);
    expect(comparerVersions('v13.1', 'v13')).toBeGreaterThan(0);
    expect(comparerVersions('v15', 'V15.0')).toBe(0);
    expect(VERSION_MINIMALE).toBe('v12.2');
  });

  it('ne suit jamais les fichiers de l’application ni les fichiers générés', () => {
    expect(estSuivi('src/core/app/socle.ts')).toBe(true);
    for (const c of [
      'CADRAGE.md',
      'LICENSE',
      'NOTICE',
      'plan/tasks/F01.md',
      'docs/conformite/RGAA-AUDIT.json',
      'garde-fous.lock.json',
      '.kit/manifeste.json',
      'kit-socle-application-v14.zip',
    ])
      expect(estSuivi(c)).toBe(false);
  });
});

describe('fusions', () => {
  it('JSON : les choix de l’application gagnent, les nouveautés du kit arrivent', () => {
    const conflits = [];
    const r = fusionnerJson(
      { name: 'kit', scripts: { a: '1', vieux: 'x' }, controles: { mutation: 'demande' } },
      { name: 'appli', scripts: { a: '1', vieux: 'x', mien: 'm' }, controles: { mutation: 'lot' } },
      { name: 'kit', scripts: { a: '2', b: '1' }, controles: { mutation: 'finition' } },
      [],
      conflits,
    );
    expect(r).toEqual({ name: 'appli', scripts: { a: '2', mien: 'm', b: '1' }, controles: { mutation: 'lot' } });
    expect(conflits).toEqual(['controles.mutation']);
  });

  it('classe chaque fichier : remplacé, fusionné, conflit, arbitrages', () => {
    const t = (s) => Buffer.from(s);
    const base = new Map([
      ['a.ts', t('1\n2\n3\n')],
      ['b.ts', t('1\n2\n3\n')],
      ['c.ts', t('x\n')],
      ['d.ts', t('d\n')],
      ['e.ts', t('e\n')],
    ]);
    const nouveau = new Map([
      ['a.ts', t('1\n2\nTROIS\n')],
      ['b.ts', t('1\nDEUX\n3\n')],
      ['c.ts', t('y\n')],
      ['d.ts', t('D\n')],
      ['e.ts', t('E\n')],
    ]);
    const local = new Map([
      ['a.ts', t('UN\n2\n3\n')],
      ['b.ts', t('1\ndeux\n3\n')],
      ['c.ts', t('x\r\n')],
      ['d.ts', t('mien\n')],
      ['e.ts', t('mien\n')],
    ]);
    const { actions } = classer({ base, nouveau, lireLocal: (c) => local.get(c), garder: new Set(['d.ts']), prendre: new Set(['e.ts']) });
    const type = (c) => actions.find((a) => a.chemin === c);
    expect(type('a.ts')).toMatchObject({ type: 'fusionne' });
    expect(type('a.ts').contenu.toString()).toBe('UN\n2\nTROIS\n');
    expect(type('b.ts')).toMatchObject({ type: 'conflit', action: 'conflit' });
    expect(type('b.ts').fusion.toString()).toContain('<<<<<<< application');
    expect(type('c.ts')).toMatchObject({ type: 'remplace' }); // fin de ligne Windows : non retouché
    expect(type('d.ts')).toMatchObject({ action: 'garder', type: 'arbitre' });
    expect(type('e.ts').contenu.toString()).toBe('E\n');
  });

  it('v18 : un fichier qui ne diffère que par des commentaires prend la version du kit, sans conflit', () => {
    expect(memeCode('src/a.ts', '/** F12 */\nconst a = 1; // x\n', '/** générique */\nconst a = 1; // x\n')).toBe(true);
    expect(memeCode('src/a.ts', '// pôle\nconst a = 1;\n', '// équipe\n\n  const a = 1;\n')).toBe(true);
    expect(memeCode('src/a.ts', "const u = 'http://a';\n", "const u = 'http://b';\n")).toBe(false);
    expect(memeCode('src/a.md', 'a', 'a ')).toBe(false);
    expect(memeCode('src/a.css', '/* a */\n.x{}\n', '/* b */\n.x{}\n')).toBe(false);
    expect(memeCode('vite.config.ts', '// a\nx;\n', '// b\nx;\n')).toBe(false);
  });

  it('v18 : memeCode reste prudent (chaînes, directives, gabarits, blancs dans une chaîne)', () => {
    // « /* » dans une chaîne n'ouvre pas de commentaire : le code qui suit compte.
    expect(memeCode('src/a.ts', "const g = '**/*.ts';\nconst a = 1;\n", "const g = '**/*.ts';\nconst a = 2;\n")).toBe(false);
    // Directives : jamais traitées comme de simples commentaires.
    expect(memeCode('src/a.ts', '// @ts-expect-error\nx();\n', 'x();\n')).toBe(false);
    expect(memeCode('src/a.ts', '/* eslint-disable */\nx();\n', 'x();\n')).toBe(false);
    expect(memeCode('src/a.ts', '/// <reference types="vite/client" />\nx();\n', 'x();\n')).toBe(false);
    expect(memeCode('src/a.ts', '// prettier-ignore\nx();\n', 'x();\n')).toBe(false);
    // Une ligne « // » dans un gabarit multi-lignes est du texte, pas un commentaire.
    expect(memeCode('src/a.ts', 'const t = `\n// a\n`;\n', 'const t = `\n// b\n`;\n')).toBe(false);
    // Les blancs à l'intérieur d'une ligne comptent (chaîne).
    expect(memeCode('src/a.ts', "const s = 'a b';\n", "const s = 'ab';\n")).toBe(false);
    // Code après la fin d'un bloc de commentaire multi-lignes : prudence.
    expect(memeCode('src/a.ts', '/* a\n */ x();\n', '/* b\n */ y();\n')).toBe(false);
    // Commentaire en fin de ligne : compte (il peut être dans une chaîne).
    expect(memeCode('src/a.ts', 'x(); // a\n', 'x(); // b\n')).toBe(false);
    const t = (x) => Buffer.from(x);
    const { actions } = classer({
      base: new Map(),
      nouveau: new Map([['src/core/ui/X.tsx', t('/** kit */\nexport const X = 1;\n')]]),
      lireLocal: () => t('/** appli, F12 */\nexport const X = 1;\n'),
    });
    expect(actions[0]).toMatchObject({ action: 'ecrire', type: 'fusionne' });
    expect(actions[0].contenu.toString()).toContain('/** kit */');
  });

  it('v17 : registre des modules d’une ligne remis un module par ligne avant la fusion (pas de conflit)', () => {
    const t = (x) => Buffer.from(x);
    const avant = "import { A } from './a';\n\nexport const MODULES: readonly M[] = [A];\n";
    const appli = "import { A } from './a';\nimport { B } from './b';\n\nexport const MODULES: readonly M[] = [A, B];\n";
    const kit =
      "import { A } from './a';\n\n// Un module par ligne : chaque nouveau module ajoute une ligne (fusion sans conflit en construction parallèle).\n// prettier-ignore\nexport const MODULES: readonly M[] = [\n  A,\n];\n";
    const { actions } = classer({
      base: new Map([[REGISTRE, t(avant)]]),
      nouveau: new Map([[REGISTRE, t(kit)]]),
      lireLocal: () => t(appli),
    });
    expect(actions).toHaveLength(1);
    expect(actions[0].action).toBe('ecrire');
    expect(actions[0].contenu.toString()).toBe(registreParLigne(appli));
    expect(actions[0].contenu.toString()).toContain('  A,\n  B,\n];');
    // Registre atypique (virgule dans un commentaire) : jamais reformaté
    const atypique = 'export const MODULES: readonly M[] = [A, // voir a, b\n B];\n';
    expect(registreParLigne(atypique)).toBe(atypique);
  });

  it('reporte sur la version du kit les lignes que l’application a seulement ajoutées à côté d’un passage changé', () => {
    const b = (t) => Buffer.from(t);
    const base = new Map([['m.ts', b('debut\n  a: [R.chef],\n  b: [R.chef],\n};\n')]]);
    const nouveau = new Map([['m.ts', b('debut\n  a: [R.gestionnaire],\n  b: [R.gestionnaire],\n};\n')]]);
    const locaux = { 'm.ts': b('debut\n  a: [R.chef],\n  b: [R.chef],\n  module: [R.chef],\n};\n') };
    const { actions } = classer({ base, nouveau, lireLocal: (c) => locaux[c] });
    expect(actions[0]).toMatchObject({ action: 'ecrire', type: 'fusionne', reporte: true });
    expect(actions[0].contenu.toString()).toBe('debut\n  a: [R.gestionnaire],\n  b: [R.gestionnaire],\n  module: [R.chef],\n};\n');
    // Une ligne du kit modifiée par l'application reste un conflit à arbitrer.
    const retouche = { 'm.ts': b('debut\n  a: [R.admin],\n  b: [R.chef],\n  module: [R.chef],\n};\n') };
    expect(classer({ base, nouveau, lireLocal: (c) => retouche[c] }).actions[0]).toMatchObject({ action: 'conflit' });
  });
});

describe('npm run kit:mettre-a-jour', () => {
  const kitV1 = {
    'kit.json': '{ "version": "v20" }',
    'package.json': JSON.stringify({ name: 'kit', variante: 'v1', scripts: { a: '1' }, dependencies: { x: '1' } }, null, 2),
    'src/core/a.ts': 'a\nb\nc\n',
    'src/core/b.ts': '1\n2\n3\n',
    'src/core/retire.ts': 'r\n',
    'tools/t.mjs': 't1\n',
    'CADRAGE.md': 'fiche\n',
  };
  const kitV2 = {
    ...kitV1,
    'kit.json': '{ "version": "v21" }',
    'package.json': JSON.stringify({ name: 'kit', variante: 'v1', scripts: { a: '2', b: '1' }, dependencies: { x: '2' } }, null, 2),
    'src/core/a.ts': 'a\nb\nC\n',
    'src/core/b.ts': '1\nDEUX\n3\n',
    'src/core/nouveau.ts': 'n\n',
    'tools/t.mjs': 't2\n',
    'CADRAGE.md': 'fiche du kit v2\n',
  };
  delete kitV2['src/core/retire.ts'];

  function application() {
    const racine = temporaire();
    ecrire(racine, kitV1);
    ecrire(racine, {
      'src/core/a.ts': 'A\nb\nc\n',
      'src/core/b.ts': '1\ndeux\n3\n',
      'CADRAGE.md': 'fiche remplie\n',
      'src/modules/clients/index.ts': 'export const roles = [R.chef_projet];\n',
      'package.json': JSON.stringify({ name: 'appli', variante: 'v1', scripts: { a: '1' }, dependencies: { x: '1', y: '1' } }, null, 2),
    });
    writeFileSync(join(racine, 'kit-v1.zip'), zip(kitV1));
    writeFileSync(join(racine, 'kit-v2.zip'), zip(kitV2));
    git(racine, 'init', '-q', '-b', 'main');
    git(racine, 'config', 'user.email', 'test@exemple.fr');
    git(racine, 'config', 'user.name', 'Test');
    return racine;
  }
  const commit = (racine) => {
    git(racine, 'add', '-A');
    git(racine, 'commit', '-qm', 'etat');
  };

  it('refuse sans manifeste, puis rattrape une application installée avant la v16', async () => {
    const racine = application();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await expect(principal(['kit-v2.zip'], racine)).rejects.toThrow(/--rattrapage/);
    // Avant la v12.2 : refusé, rien n'est écrit.
    writeFileSync(join(racine, 'kit-socle-application-v12.1.zip'), zip({ 'README.md': 'x' }));
    await expect(principal(['--rattrapage', join(racine, 'kit-socle-application-v12.1.zip')], racine)).rejects.toThrow(
      /garantie à partir de la v12\.2/,
    );
    expect(existsSync(join(racine, '.kit'))).toBe(false);
    await principal(['--rattrapage', join(racine, 'kit-v1.zip')], racine);
    expect(lireManifeste(racine)).toMatchObject({ version: 'v20', variante: 'v1', zip: '.kit/kit-v1.zip' });
  });

  it('simule sans rien écrire, puis applique : remplace, fusionne, garde, signale', async () => {
    const racine = application();
    const sortie = [];
    vi.spyOn(console, 'log').mockImplementation((m) => sortie.push(m));
    await principal(['--rattrapage', join(racine, 'kit-v1.zip')], racine);
    commit(racine);

    await principal([join(racine, 'kit-v2.zip')], racine);
    expect(sortie.join('\n')).toContain('Mise à jour du kit v20 → v21 (simulation)');
    expect(lire(racine, 'tools/t.mjs')).toBe('t1\n');

    const commandes = [];
    await principal([join(racine, 'kit-v2.zip'), '--appliquer'], racine, (c, a) => (commandes.push([c, ...a].join(' ')), 0));
    expect(commandes).toEqual([]); // conflit à arbitrer : installations reportées
    expect(lire(racine, 'tools/t.mjs')).toBe('t2\n'); // non retouché : remplacé
    expect(lire(racine, 'src/core/a.ts')).toBe('A\nb\nC\n'); // retouché : fusionné
    expect(lire(racine, 'src/core/b.ts')).toBe('1\ndeux\n3\n'); // conflit : version locale gardée
    expect(lire(racine, '.kit/conflits/src/core/b.ts.kit')).toBe('1\nDEUX\n3\n');
    expect(lire(racine, '.kit/conflits/src/core/b.ts.fusion')).toContain('>>>>>>> nouveau kit');
    expect(existsSync(join(racine, 'src/core/retire.ts'))).toBe(false); // retiré du kit
    expect(lire(racine, 'src/core/nouveau.ts')).toBe('n\n');
    expect(lire(racine, 'CADRAGE.md')).toBe('fiche remplie\n'); // fichier de l'application
    expect(lire(racine, 'src/modules/clients/index.ts')).toContain('R.chef_projet'); // pas de migration v13 pour v20 → v21
    expect(JSON.parse(lire(racine, 'package.json'))).toEqual({
      name: 'appli',
      variante: 'v1',
      scripts: { a: '2', b: '1' },
      dependencies: { x: '2', y: '1' },
    });
    expect(lireManifeste(racine)).toMatchObject({ version: 'v21', zip: '.kit/kit-v2.zip', misesAJour: [{ de: 'v20', vers: 'v21' }] });
    expect(existsSync(join(racine, '.kit/kit-v1.zip'))).toBe(false);
    expect(sortie.join('\n')).toMatch(/À faire : npm install \(dépendances modifiées\)/);
    expect(sortie.join('\n')).toMatch(/installations reportées/);
  });

  it('v22.3 : enchaîne npm install, le navigateur de test et liste les migrations V3', async () => {
    const appels = [];
    const executer = (c, a) => (appels.push([c.replace('.cmd', ''), ...a].join(' ')), 0);
    const base = { npmInstall: true, playwrightAvant: '1.57.0', playwrightApres: '1.65.2', installer: true, executer };
    let lignes = finaliser({ ...base, migrations: ['supabase/migrations/0005_qualite_lecture.sql'], migrer: false });
    expect(appels).toEqual(['npm install --no-audit --no-fund', 'npx playwright install chromium']);
    expect(lignes.join('\n')).toMatch(/0005_qualite_lecture\.sql → npm run supabase:migrer/);
    appels.length = 0;
    lignes = finaliser({
      ...base,
      npmInstall: false,
      playwrightApres: '1.57.0',
      migrations: ['supabase/migrations/0005_x.sql'],
      migrer: true,
    });
    expect(appels).toEqual(['npm run supabase:migrer']);
    expect(lignes.join('\n')).toMatch(/Dépendances inchangées/);
    appels.length = 0;
    lignes = finaliser({ ...base, installer: false, migrations: [], migrer: false });
    expect(appels).toEqual([]);
    expect(lignes.join('\n')).toMatch(/À faire : npx playwright install chromium/);
    lignes = finaliser({ ...base, executer: () => 1, migrations: [], migrer: false });
    expect(lignes.join('\n')).toMatch(/npm install a échoué/);
  });

  it('v22.3 : trouve le zip posé à la racine quand .kit/arrivee/ est vide, et le range après application', async () => {
    const racine = application();
    const sortie = [];
    vi.spyOn(console, 'log').mockImplementation((t) => sortie.push(String(t)));
    await principal(['--rattrapage', join(racine, 'kit-v1.zip')], racine);
    writeFileSync(join(racine, 'kit-socle-application-v21.zip'), readFileSync(join(racine, 'kit-v2.zip')));
    rmSync(join(racine, 'kit-v2.zip'));
    commit(racine);
    await principal([], racine);
    expect(sortie.join('\n')).toContain('Mise à jour du kit v20 → v21 (simulation)');
    await principal(['--appliquer', '--garder', 'src/core/b.ts'], racine, () => 0);
    expect(existsSync(join(racine, 'kit-socle-application-v21.zip'))).toBe(false);
    expect(lireManifeste(racine)).toMatchObject({ version: 'v21', zip: '.kit/kit-socle-application-v21.zip' });
  });

  it('refuse d’appliquer sur un dépôt non commité, ou une version qui n’est pas plus récente', async () => {
    const racine = application();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await principal(['--rattrapage', join(racine, 'kit-v1.zip')], racine);
    await expect(principal([join(racine, 'kit-v2.zip'), '--appliquer'], racine)).rejects.toThrow(/non commitées/);
    commit(racine);
    await expect(principal([join(racine, 'kit-v1.zip'), '--appliquer'], racine)).rejects.toThrow(/pas plus récent/);
  });
});

describe('manifeste et adaptations', () => {
  it('v17 : résout le conflit de format du registre posé par l’outil v16', async () => {
    const racine = temporaire();
    const kit =
      "import { A } from './a';\n\n// Un module par ligne : chaque nouveau module ajoute une ligne (fusion sans conflit en construction parallèle).\n// prettier-ignore\nexport const MODULES: readonly M[] = [\n  A,\n];\n";
    ecrire(racine, {
      'src/modules/index.ts': "import { A } from './a';\nimport { B } from './b';\n\nexport const MODULES: readonly M[] = [A, B];\n",
      '.kit/conflits/src/modules/index.ts.kit': kit,
      '.kit/conflits/src/modules/index.ts.fusion': '<<<<<<<',
      '.kit/conflits/autre.ts.kit': 'x',
    });
    const notes = [];
    await migrerV17({ racine, journal: (m) => notes.push(m) });
    expect(readFileSync(join(racine, 'src/modules/index.ts'), 'utf8')).toContain('  A,\n  B,\n];');
    expect(existsSync(join(racine, '.kit/conflits/src'))).toBe(false);
    expect(existsSync(join(racine, '.kit/conflits/autre.ts.kit'))).toBe(true);
    expect(notes[0]).toMatch(/rien à arbitrer/);
    // Vrai conflit (le kit a retiré une ligne que l'application garde) : laissé à l'arbitrage
    const autre = temporaire();
    ecrire(autre, {
      'src/modules/index.ts': "import { A } from './a';\nexport const ANCIEN = 1;\nexport const MODULES: readonly M[] = [A];\n",
      '.kit/conflits/src/modules/index.ts.kit': kit,
    });
    await migrerV17({ racine: autre, journal: () => {} });
    expect(existsSync(join(autre, '.kit/conflits/src/modules/index.ts.kit'))).toBe(true);
  });

  it('v18 : la migration résout les conflits « commentaires seulement » posés par un outil plus ancien', async () => {
    const racine = temporaire();
    ecrire(racine, {
      'src/core/ui/Gantt.tsx': '/** SPEC §5.8 */\nexport const G = 1;\n',
      '.kit/conflits/src/core/ui/Gantt.tsx.kit': '/** générique */\nexport const G = 1;\n',
      '.kit/conflits/src/core/ui/Gantt.tsx.fusion': '<<<<<<<',
      'src/core/app/Shell.tsx': 'const a = 1;\n',
      '.kit/conflits/src/core/app/Shell.tsx.kit': 'const a = 2;\n',
    });
    const notes = [];
    await migrerV18({ racine, journal: (m) => notes.push(m) });
    expect(readFileSync(join(racine, 'src/core/ui/Gantt.tsx'), 'utf8')).toContain('générique');
    expect(existsSync(join(racine, '.kit/conflits/src/core/ui'))).toBe(false);
    expect(existsSync(join(racine, '.kit/conflits/src/core/app/Shell.tsx.kit'))).toBe(true);
    expect(notes[0]).toMatch(/1 conflit\(s\) résolu/);
  });

  it('v18 : DATE_DEMO en double dans amorcage.ts (celle de l’application et celle du kit) : celle de l’application reste', async () => {
    // Copie du bloc ajouté par le kit v18 en fin de src/demo/amorcage.ts (le dossier variantes/ n'existe plus dans un projet).
    const blocKit =
      '/**\n * Date de référence de la démonstration : `null` (défaut du kit) = date réelle du poste ; une application dont les données de\n * démonstration sont datées fixe ici leur date (retards et échéances restent ceux de la SPEC quelle que soit la date réelle).\n * `?today=AAAA-MM-JJ` la remplace en démonstration ; il est ignoré sur un dossier réel.\n */\nexport const DATE_DEMO: string | null = null;\n';
    const kit = `export const PROJET = 1;\n\n${blocKit}`;
    const appli = "export const PROJET = 1;\n\n/** Démo datée. */\nexport const DATE_DEMO = '2026-11-22';\n\nexport function f() {}\n";
    const racine = temporaire();
    ecrire(racine, { 'src/demo/amorcage.ts': `${appli}\n${blocKit}` });
    const notes = [];
    await migrerV18({ racine, journal: (m) => notes.push(m) });
    expect(readFileSync(join(racine, 'src/demo/amorcage.ts'), 'utf8')).toBe(appli);
    expect(notes[0]).toMatch(/DATE_DEMO de l’application gardée/);
    // Une seule déclaration (cas général) : rien ne change.
    ecrire(racine, { 'src/demo/amorcage.ts': kit });
    await migrerV18({ racine, journal: () => {} });
    expect(readFileSync(join(racine, 'src/demo/amorcage.ts'), 'utf8')).toBe(kit);
  });

  it('range le zip du kit et note les modules optionnels', () => {
    const racine = temporaire();
    ecrire(racine, { 'kit.json': '{ "version": "v16" }', 'kit-socle-application-v16.zip': 'zip' });
    expect(creerManifeste(racine, { variante: 'v2' })).toMatchObject({
      version: 'v16',
      variante: 'v2',
      zip: '.kit/kit-socle-application-v16.zip',
    });
    expect(existsSync(join(racine, 'kit-socle-application-v16.zip'))).toBe(false);
    expect(ajouterModule(racine, 'qualite').modules).toEqual(['qualite']);
  });

  it('v13 : renomme les anciens rôles dans le code de l’application', () => {
    expect(renommerRoles("roles: ['admin', 'chef_projet', \"equipe\"], R.recetteur, `recetteur`, chef_projet_x")).toBe(
      "roles: ['admin', 'gestionnaire', \"contributeur\"], R.contributeur, `contributeur`, chef_projet_x",
    );
    // Alias des anciennes matrices de test et doublons equipe + recetteur.
    expect(renommerRoles("[R.admin, R.chef, R.equipe, R.recetteur, R.lecteur], ['equipe', 'recetteur']")).toBe(
      "[R.admin, R.gestionnaire, R.contributeur, R.lecteur], ['contributeur']",
    );
  });

  it('inscrit les garde-fous changés dans plan/GARDE-FOUS.md (demandes en attente)', () => {
    const racine = mkdtempSync(join(tmpdir(), 'maj-gf-'));
    dossiers.push(racine);
    mkdirSync(join(racine, 'tools'));
    mkdirSync(join(racine, 'plan'));
    writeFileSync(
      join(racine, 'tools', 'garde-fous.mjs'),
      'console.error("[garde-fous] ERREUR tools/a.mjs (modifié) — modification d\'un garde-fou non déclarée dans plan/GARDE-FOUS.md");\n' +
        'console.error("[garde-fous] ERREUR AGENTS.md (supprimé) — modification d\'un garde-fou non déclarée dans plan/GARDE-FOUS.md");\nprocess.exit(1);\n',
    );
    writeFileSync(
      join(racine, 'plan', 'GARDE-FOUS.md'),
      '# Garde-fous\n\n## Demandes en attente\n\n_(aucune)_\n\n## Historique des validations\n\n- ancien\n',
    );
    expect(declarerGardeFous(racine, 'mise à jour du kit v15 → v16')).toBe(2);
    expect(readFileSync(join(racine, 'plan', 'GARDE-FOUS.md'), 'utf8')).toBe(
      '# Garde-fous\n\n## Demandes en attente\n\n- `tools/a.mjs` : mise à jour du kit v15 → v16 (modifié)\n- `AGENTS.md` : mise à jour du kit v15 → v16 (supprimé)\n\n## Historique des validations\n\n- ancien\n',
    );
  });

  it('liste coupée par une machine chargée : tout finit inscrit (v24.9)', () => {
    const racine = mkdtempSync(join(tmpdir(), 'maj-gf-'));
    dossiers.push(racine);
    mkdirSync(join(racine, 'tools'));
    mkdirSync(join(racine, 'plan'));
    // N'affiche que deux des cinq écarts restants à chaque appel, comme une sortie coupée.
    writeFileSync(
      join(racine, 'tools', 'garde-fous.mjs'),
      "import { readFileSync } from 'node:fs';\nconst t = readFileSync('plan/GARDE-FOUS.md', 'utf8');\n" +
        "for (const f of ['a', 'b', 'c', 'd', 'e'].filter((x) => !t.split('## Demandes')[1].includes('`' + x + '`')).slice(0, 2))\n" +
        "  console.error(`[garde-fous] ERREUR ${f} (ajouté) — modification d'un garde-fou non déclarée dans plan/GARDE-FOUS.md`);\n",
    );
    writeFileSync(
      join(racine, 'plan', 'GARDE-FOUS.md'),
      '# Garde-fous\n\n## Notes\n\n- `a` : maj (ajouté)\n\n## Demandes en attente (v2)\n\n_(aucune)_\n',
    );
    expect(declarerGardeFous(racine, 'maj')).toBe(5);
    expect(readFileSync(join(racine, 'plan', 'GARDE-FOUS.md'), 'utf8').match(/^- `/gm)).toHaveLength(6);
  });

  it('retire les imports identiques en double après une fusion de code', () => {
    const code = Buffer.from("import { a } from './a';\nimport { b } from './b';\nimport { a } from './a';\nconst x = 1;\n");
    expect(sansImportsEnDouble('x.tsx', code).toString()).toBe("import { a } from './a';\nimport { b } from './b';\nconst x = 1;\n");
    expect(sansImportsEnDouble('x.md', code)).toBe(code);
  });

  it('bloc ajouté à l’identique des deux côtés : gardé une fois, à la place du kit (v24.9)', () => {
    const b = Buffer.from('a\nfin\n');
    const bloc = 'if (x) {\n  un();\n  deux();\n}\n';
    const local = Buffer.from(`a\n${bloc}\nfin\n`);
    const nouveau = Buffer.from(`a\nb\n\n${bloc}\nfin\n`);
    const double = Buffer.from(`a\nb\n\n${bloc}\n${bloc}\nfin\n`);
    expect(sansBlocEnDouble('x.mjs', b, local, nouveau, double).toString()).toBe(nouveau.toString());
    // Le même bloc voulu à deux endroits différents : gardé aux deux.
    const loin = Buffer.from(`a\n${bloc}\nautre();\n${bloc}\nfin\n`);
    expect(sansBlocEnDouble('x.mjs', b, local, nouveau, loin)).toBe(loin);
    // Deux copies voulues d'un côté, bloc déjà dans l'origine, ou texte : rien ne change.
    expect(sansBlocEnDouble('x.mjs', b, double, nouveau, double)).toBe(double);
    expect(sansBlocEnDouble('x.mjs', nouveau, local, nouveau, double)).toBe(double);
    expect(sansBlocEnDouble('x.md', b, local, nouveau, double)).toBe(double);
  });

  it.skipIf(!SOURCES_DU_KIT)(
    'v19 : les valeurs adaptées dans le socle passent dans src/parametres.ts, et ces conflits-là se résolvent seuls',
    async () => {
      const K = new URL('../variantes/socle-precode/', import.meta.url);
      const kit = (f) => readFileSync(new URL(f, K), 'utf8');
      // Version « application » : rôles, sections et mot propres, écrits en dur comme avant la v19.
      const typesApp = kit('src/core/domain/types.ts').replace(
        "export type Role = (typeof ROLES_APPLICATION)[number]['code'];",
        "export type Role = 'admin' | 'atelier' | 'lecteur';",
      );
      const registreApp = kit('src/core/registry/types.ts')
        .replace("import { SECTIONS_MENU } from '@/parametres';\n", '')
        .replace(
          'export { SECTIONS_MENU };',
          "export const SECTIONS_MENU = ['Accueil', 'Atelier', 'Données'] as const; // sections propres",
        );
      const racine = temporaire();
      const fichiers = {
        'src/core/domain/types.ts': typesApp,
        'src/core/registry/types.ts': registreApp,
        'src/core/app/socle.ts': `${kit('src/core/app/socle.ts')}\nexport const LOGIQUE_PROPRE = 1;\n`,
        'src/parametres.ts': kit('src/parametres.ts'),
        '.kit/conflits/src/core/domain/types.ts.kit': kit('src/core/domain/types.ts'),
        '.kit/conflits/src/core/domain/types.ts.fusion': 'x',
        '.kit/conflits/src/core/registry/types.ts.kit': kit('src/core/registry/types.ts'),
        '.kit/conflits/src/core/app/socle.ts.kit': kit('src/core/app/socle.ts'),
      };
      ecrire(racine, fichiers);
      const notes = [];
      await migrerV19({ racine, journal: (m) => notes.push(m) });
      const parametres = readFileSync(join(racine, 'src/parametres.ts'), 'utf8');
      expect(parametres).toContain("{ code: 'atelier', libelle: 'atelier', voitAdministration: true },");
      expect(parametres).toContain("export const SECTIONS_MENU = ['Accueil', 'Atelier', 'Données'] as const;");
      expect(readFileSync(join(racine, 'src/core/domain/types.ts'), 'utf8')).toBe(kit('src/core/domain/types.ts'));
      expect(existsSync(join(racine, '.kit/conflits/src/core/domain/types.ts.kit'))).toBe(false);
      expect(existsSync(join(racine, '.kit/conflits/src/core/registry/types.ts.kit'))).toBe(false);
      // Une ligne de code propre à l'application : le conflit reste à arbitrer.
      expect(existsSync(join(racine, '.kit/conflits/src/core/app/socle.ts.kit'))).toBe(true);
      expect(notes.join('\n')).toMatch(/écrit avec les valeurs de l’application/);
      expect(notes.join('\n')).toMatch(/2 conflit\(s\) résolu\(s\)/);
      // SECTIONS_MENU, encore importé ailleurs, reste exporté par le kit (« export { SECTIONS_MENU } ») : pas de blocage.
    },
  );

  it.skipIf(!SOURCES_DU_KIT)(
    'v19 : le src/parametres.ts du kit est celui que la migration écrit par défaut ; un fichier déjà adapté reste',
    async () => {
      const kit = readFileSync(new URL('../variantes/socle-precode/src/parametres.ts', import.meta.url), 'utf8');
      // Le fichier du kit = le texte par défaut de la v19, plus le rôle « qualite » ajouté par la migration v21.
      expect(ajouterRoleQualite(texteParametres())).toBe(kit);
      expect(extraireValeurs({})).toEqual({});
      const racine = temporaire();
      const adapte = kit.replace("'Métier'", "'Ventes'");
      ecrire(racine, { 'src/parametres.ts': adapte });
      await migrerV19({ racine, journal: () => {} });
      expect(readFileSync(join(racine, 'src/parametres.ts'), 'utf8')).toBe(adapte);
      // Absent (outil de mise à jour récent) : créé avec les valeurs du kit.
      rmSync(join(racine, 'src/parametres.ts'));
      await migrerV19({ racine, journal: () => {} });
      expect(readFileSync(join(racine, 'src/parametres.ts'), 'utf8')).toBe(texteParametres());
    },
  );

  it.skipIf(!SOURCES_DU_KIT)('v19 : un nom retiré par le kit mais encore importé par l’application garde le conflit', async () => {
    const K = new URL('../variantes/socle-precode/', import.meta.url);
    const comptesKit = readFileSync(new URL('src/core/auth/permissions.ts', K), 'utf8');
    const comptesApp = `${comptesKit}\nexport const ROLES_SANS_EXCEPTION_PROPRIETAIRE: readonly Role[] = ['lecteur'];\n`;
    const racine = temporaire();
    ecrire(racine, {
      'src/core/auth/permissions.ts': comptesApp,
      '.kit/conflits/src/core/auth/permissions.ts.kit': comptesKit,
      'src/modules/x/regle.ts': "import { ROLES_SANS_EXCEPTION_PROPRIETAIRE } from '@core/auth/permissions';\n",
    });
    await migrerV19({ racine, journal: () => {} });
    expect(existsSync(join(racine, '.kit/conflits/src/core/auth/permissions.ts.kit'))).toBe(true);
  });
});
