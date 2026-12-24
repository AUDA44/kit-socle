// Clone une application construite avec le kit (v18), depuis la racine de l'application :
//   npm run kit:cloner -- <dossier cible> "<Nom du clone>"                       cas A : la même application, pour une autre équipe
//   npm run kit:cloner -- <dossier cible> "<Nom du clone>" --modules clients,projets   cas B : base d'une nouvelle application
//   … --sans-controle   ne lance pas l'installation ni le contrôle dans le clone
// Le clone naît dans un dossier à côté, avec son propre dépôt git et un premier commit ; rien n'est envoyé sur GitHub.
// Il garde le manifeste .kit/ : il suivra les versions suivantes du kit. Il ne garde aucun lien avec l'original.
// Rien de l'original n'est modifié. Rapport : plan/CLONE.md dans le clone.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Supprime les captures de référence Linux (`*-linux.png`) créées localement : seule la CI produit les références Linux. */
export function retirerCapturesLinux(dossier) {
  if (!existsSync(dossier)) return 0;
  let n = 0;
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) n += retirerCapturesLinux(chemin);
    else if (entree.name.endsWith('-linux.png') && chemin.split(sep).includes('__captures__')) {
      rmSync(chemin);
      n += 1;
    }
  }
  return n;
}

/** Jamais copiés : rapports de mise à jour, captures, documents de référence fournis par l'original (les relectures restent : la traçabilité les exige). */
export const EXCLUS = [
  'plan/mises-a-jour/',
  'plan/journal/',
  'tests/e2e/__captures__/',
  'tests/e2e/lot/__captures__/',
  'docs/references/',
  'reports/',
  'coverage/',
];
/** Gardés même s'ils sont sous un dossier exclu (gabarits utiles). */
const GARDES = ['docs/references/README.md'];
/** Collections du socle : jamais retirées des tests, même si un module porte le même nom. */
const COLLECTIONS_SOCLE = ['projet', 'projets', 'personnes', 'vues', 'users'];
/** Fichiers sans lesquels le clonage n'a pas de sens (vérifiés avant toute copie). */
const REQUIS = ['src/core/app/marque.ts', 'src/modules/index.ts', 'src/conformite.json', 'package.json'];
/** Toujours gardé : le module d'administration (comptes, droits, sauvegardes). */
export const MODULES_TOUJOURS = ['admin'];
export const A_CONFIRMER = 'À confirmer (clone : à renseigner pour cette nouvelle application)';

const lire = (racine, f) => readFileSync(join(racine, f), 'utf8');
const ecrire = (racine, f, t) => writeFileSync(join(racine, f), t);

export function slug(nom) {
  return nom
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
/** « Suivi Atelier Sud » → « Suivi-Atelier-Sud.html » */
export const fichierHtml = (nom) =>
  `${nom
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.html`;

export function exclu(chemin) {
  if (GARDES.includes(chemin)) return false;
  return EXCLUS.some((e) => chemin.startsWith(e));
}

/** Modules de l'application : { id, constante } lus dans src/modules/index.ts. */
export function lireModules(texteRegistre) {
  return [...texteRegistre.matchAll(/^import \{ (\w+) \} from '\.\/([\w-]+)';$/gm)].map((m) => ({ id: m[2], constante: m[1] }));
}

/** Retire des modules du registre (import et ligne du tableau). */
export function retirerDuRegistre(texte, retires) {
  let t = texte;
  for (const { id, constante } of retires) {
    t = t.replace(new RegExp(`^import \\{ ${constante} \\} from '\\./${id}';\\n`, 'm'), '');
    t = t.replace(new RegExp(`^\\s*${constante},\\n`, 'm'), '');
    t = t.replace(new RegExp(`([\\[,]\\s*)${constante}\\b\\s*,?`), '$1');
  }
  return t;
}

/** Imports d'un module gardé vers un module retiré (chemins relatifs ou alias @modules). */
export function dependancesInterdites(racine, gardes, retires) {
  const ids = new Set(retires.map((r) => r.id));
  const out = [];
  const parcourir = (dossier) => {
    for (const e of readdirSync(dossier, { withFileTypes: true })) {
      const p = join(dossier, e.name);
      if (e.isDirectory()) parcourir(p);
      else if (/\.(tsx?|mjs|js)$/.test(e.name)) {
        const texte = readFileSync(p, 'utf8');
        for (const m of texte.matchAll(/from\s+'([^']+)'/g)) {
          const cible = m[1].startsWith('@modules/')
            ? m[1].split('/')[1]
            : m[1].startsWith('.')
              ? relative(join(racine, 'src/modules'), resolve(dirname(p), m[1])).split(sep)[0]
              : null;
          if (cible && ids.has(cible)) out.push(`${relative(racine, p).split(sep).join('/')} → ${cible}`);
        }
      }
    }
  };
  for (const g of gardes) if (existsSync(join(racine, 'src/modules', g.id))) parcourir(join(racine, 'src/modules', g.id));
  return out;
}

/** Lignes de fichiers de test du socle qui citent un module retiré (droits « id.xxx », collections « /id.json »). */
export function retirerLignesDeTests(texte, ids) {
  const collections = ids.filter((id) => !COLLECTIONS_SOCLE.includes(id));
  const motif = new RegExp(`'(?:${ids.join('|')})\\.[\\w-]+'${collections.length ? `|/(?:${collections.join('|')})\\.json'` : ''}`);
  return texte
    .split('\n')
    .filter((l) => !(motif.test(l) && /^\s*'[^']*'\s*[:,]/.test(l)))
    .join('\n');
}

/** Nom de l'application lu dans marque.ts (chaîne entre apostrophes, guillemets ou backticks sans interpolation). */
export function lireNom(texteMarque) {
  const m = /NOM_APPLICATION\s*(?::\s*string\s*)?=\s*(['"`])((?:(?!\1).)+)\1/.exec(texteMarque);
  return m && !m[2].includes('${') ? m[2] : null;
}

/** Documents propres à l'application, où l'ancien nom devient le nouveau (jamais les consignes, le socle ni plan/). */
export function docApplication(chemin) {
  if (!chemin.endsWith('.md')) return false;
  if (/^README[^/]*\.md$/.test(chemin) || ['PRODUCT.md', 'DESIGN.md'].includes(chemin)) return true;
  return chemin.startsWith('docs/') && !chemin.startsWith('docs/socle/') && !chemin.startsWith('docs/references/');
}

/** Remplace un nom entier (pas à l'intérieur d'un autre mot). */
export function remplacerNom(texte, ancien, nouveau) {
  const echappe = ancien.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return texte.replace(new RegExp(`(?<![\\p{L}\\p{N}_-])${echappe}(?![\\p{L}\\p{N}_-])`, 'gu'), nouveau);
}

function git(racine, ...args) {
  return execFileSync('git', args, { cwd: racine, encoding: 'utf8' });
}

export function cloner({ source, cible, nom, modules = null, controle = true, journal = console.log, date = new Date() }) {
  const le = date.toISOString().slice(0, 10);
  // 1. Prérequis
  if (!existsSync(join(source, '.kit/manifeste.json')))
    throw new Error("pas de manifeste .kit/ : mettez d'abord l'application à jour avec un kit v16 ou plus récent.");
  if (git(source, 'status', '--porcelain').trim())
    throw new Error("des modifications ne sont pas committées dans l'application : committez-les avant de la cloner.");
  if (existsSync(cible) && readdirSync(cible).length) throw new Error(`le dossier cible n'est pas vide : ${cible}`);
  const src = resolve(source);
  const dst = resolve(cible);
  if (dst === src || dst.startsWith(src + sep)) throw new Error("le clone doit naître hors de l'application (dans un dossier à côté).");
  if (!nom || !nom.trim()) throw new Error('donnez le nom du clone.');
  if (!slug(nom)) throw new Error('le nom du clone doit contenir au moins une lettre ou un chiffre.');
  const manquants = REQUIS.filter((f) => !existsSync(join(source, f)));
  if (manquants.length) throw new Error(`fichiers attendus absents : ${manquants.join(', ')}.`);
  const ancien = lireNom(lire(source, 'src/core/app/marque.ts'));
  if (!ancien) throw new Error('nom de l’application introuvable dans src/core/app/marque.ts (NOM_APPLICATION).');
  const tous = lireModules(lire(source, 'src/modules/index.ts'));
  let retires = [];
  if (modules) {
    const voulus = new Set([...modules, ...MODULES_TOUJOURS]);
    const inconnus = modules.filter((m) => !tous.some((t) => t.id === m));
    if (inconnus.length) throw new Error(`modules inconnus : ${inconnus.join(', ')} (modules : ${tous.map((t) => t.id).join(', ')}).`);
    retires = tous.filter((t) => !voulus.has(t.id));
    const interdits = dependancesInterdites(
      source,
      tous.filter((t) => voulus.has(t.id)),
      retires,
    );
    if (interdits.length)
      throw new Error(
        `un module gardé utilise un module retiré : gardez-le aussi, ou retirez celui qui en dépend.\n  ${interdits.slice(0, 12).join('\n  ')}`,
      );
  }

  // 2. Copie des fichiers suivis par git, sans l'historique propre à l'original. En cas d'échec, le clone est effacé.
  const existait = existsSync(cible);
  mkdirSync(cible, { recursive: true });
  try {
    return copierEtPreparer({ source, cible, nom, ancien, tous, retires, controle, journal, le });
  } catch (e) {
    rmSync(cible, { recursive: true, force: true });
    if (existait) mkdirSync(cible, { recursive: true });
    throw e;
  }
}

function copierEtPreparer({ source, cible, nom, ancien, retires, controle, journal, le }) {
  const fichiers = git(source, 'ls-files', '-z').split('\0').filter(Boolean);
  let copies = 0;
  for (const f of fichiers) {
    if (exclu(f) || !existsSync(join(source, f)) || statSync(join(source, f)).isDirectory()) continue;
    if (retires.some((r) => f.startsWith(`src/modules/${r.id}/`))) continue;
    mkdirSync(dirname(join(cible, f)), { recursive: true });
    cpSync(join(source, f), join(cible, f));
    copies++;
  }

  // 3. Nouvelle identité
  const fichier = fichierHtml(nom);
  let marque = lire(cible, 'src/core/app/marque.ts');
  marque = marque
    .replace(/NOM_APPLICATION = '[^']*'/, `NOM_APPLICATION = '${nom.replace(/'/g, '’')}'`)
    // Un FICHIER_APPLICATION écrit en dur est renommé ; celui du kit (`${NOM_APPLICATION}.html`) suit le nom tout seul.
    .replace(/FICHIER_APPLICATION = '[^']*'/, `FICHIER_APPLICATION = '${fichier}'`);
  ecrire(cible, 'src/core/app/marque.ts', marque);
  const pkg = JSON.parse(lire(cible, 'package.json'));
  pkg.name = slug(nom);
  pkg.version = '0.1.0';
  pkg.description = `${nom} (créée par clonage de ${ancien} le ${le})`;
  if (pkg.appFile) pkg.appFile = fichier;
  ecrire(cible, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
  if (existsSync(join(cible, 'package-lock.json'))) {
    const lock = JSON.parse(lire(cible, 'package-lock.json'));
    lock.name = pkg.name;
    if (lock.packages?.['']) lock.packages[''].name = pkg.name;
    ecrire(cible, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  }
  // Documents de l'application : l'ancien nom devient le nouveau (jamais plan/, qui raconte l'histoire de l'original,
  // ni les consignes de l'agent ou la documentation du socle).
  for (const f of fichiers.filter((x) => docApplication(x) && existsSync(join(cible, x)))) {
    const t = lire(cible, f);
    const r = remplacerNom(t, ancien, nom);
    if (r !== t) ecrire(cible, f, r);
  }

  // 4. Remise à zéro : contacts RGPD, manifeste, journal
  const conf = JSON.parse(lire(cible, 'src/conformite.json'));
  for (const k of Object.keys(conf.contacts || {})) conf.contacts[k] = A_CONFIRMER;
  ecrire(cible, 'src/conformite.json', `${JSON.stringify(conf, null, 2)}\n`);
  const man = JSON.parse(lire(cible, '.kit/manifeste.json'));
  man.cloneDe = { application: ancien, le, modulesRetires: retires.map((r) => r.id) };
  if (Array.isArray(man.modules)) man.modules = man.modules.filter((m) => !retires.some((r) => r.id === m));
  ecrire(cible, '.kit/manifeste.json', `${JSON.stringify(man, null, 2)}\n`);
  const entete = `\n## Clone (${le})\n\nApplication créée par clonage de « ${ancien} »${retires.length ? `, sans les modules ${retires.map((r) => r.id).join(', ')}` : ''}. L'historique ci-dessus est celui de l'original.\n`;
  if (existsSync(join(cible, 'plan/JOURNAL.md'))) ecrire(cible, 'plan/JOURNAL.md', lire(cible, 'plan/JOURNAL.md') + entete);

  // 5. Cas B : retrait des modules non gardés
  const aRecadrer = [];
  /** Fichiers de code retouchés par le clonage : remis en forme (Prettier) après l'installation. */
  const retouches = [];
  if (retires.length) {
    const ids = retires.map((r) => r.id);
    ecrire(cible, 'src/modules/index.ts', retirerDuRegistre(lire(cible, 'src/modules/index.ts'), retires));
    // Tests unitaires (socle et modules gardés) : lignes de liste qui citent un droit ou une collection d'un module retiré.
    for (const f of fichiers.filter((x) => /^src\/.+\.test\.tsx?$/.test(x) && existsSync(join(cible, x)))) {
      const t = lire(cible, f);
      const r = retirerLignesDeTests(t, ids);
      if (r !== t) {
        ecrire(cible, f, r);
        retouches.push(f);
        aRecadrer.push(`lignes citant ${ids.join(', ')} retirées de ${f} (à relire)`);
      }
    }
    const e2e = join(cible, 'tests/e2e');
    if (existsSync(e2e))
      for (const f of readdirSync(e2e).filter((x) => x.endsWith('.spec.ts'))) {
        const t = readFileSync(join(e2e, f), 'utf8');
        const cite = (id) =>
          f === `${id}.spec.ts` || new RegExp(`#/${id}(?![\\w-])`).test(t) || t.includes(`'/${id}'`) || t.includes(`'/${id}/`);
        if (ids.some(cite)) {
          rmSync(join(e2e, f));
          aRecadrer.push(`test de parcours retiré : tests/e2e/${f}`);
        }
      }
    const bandeau = `> **Clone à recadrer (${le})** : modules retirés : ${ids.join(', ')}. Les sections qui les décrivent sont à supprimer (tâche R00 de plan/PROGRESS.md).\n\n`;
    for (const f of ['docs/SPEC.md', 'docs/BUSINESS_RULES.md', 'docs/DATA_MODEL.md'])
      if (existsSync(join(cible, f))) ecrire(cible, f, bandeau + lire(cible, f));
    const tache = `\n## Recadrage du clone\n\n- [ ] R00 Recadrer le clone : retirer de la SPEC, des règles métier, du modèle de données, des données de démonstration et des tests ce qui concerne ${ids.join(', ')} ; \`npm run check:lot\` vert. Voir plan/CLONE.md.\n`;
    if (existsSync(join(cible, 'plan/PROGRESS.md'))) ecrire(cible, 'plan/PROGRESS.md', lire(cible, 'plan/PROGRESS.md') + tache);
  }

  // 6. Dépôt git et premier commit
  git(cible, 'init', '-q', '-b', 'main');
  git(cible, 'add', '-A');
  git(cible, '-c', 'user.name=Kit socle', '-c', 'user.email=kit@local', 'commit', '-q', '--no-verify', '-m', `Clone de ${ancien} : ${nom}`);

  // 7. Contrôle dans le clone
  const controles = [];
  if (controle) {
    const lancer = (titre, ...args) => {
      journal(`[clone] ${titre}…`);
      const r = spawnSync('npm', args, { cwd: cible, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      controles.push({ titre, ok: r.status === 0, sortie: `${r.stdout}\n${r.stderr}`.trim().split('\n').slice(-15).join('\n') });
      return r.status === 0;
    };
    if (lancer('Installation des dépendances', 'ci', '--no-audit', '--no-fund'))
      if (
        (!retouches.length || lancer('Mise en forme des fichiers retouchés', 'exec', '--', 'prettier', '--write', ...retouches)) &&
        lancer('Conformité régénérée', 'run', '-s', 'conformite') &&
        lancer('Construction', 'run', '-s', 'build') &&
        // Leçon v24.1 : les références Linux se créent sur la CI (artefact « qualite »), jamais ici : un autre Chrome change
        // les pixels. Sous Linux (session cloud), pas de captures:maj ; ailleurs, seules celles du poste sont créées.
        (process.platform === 'linux' || lancer('Captures de référence du poste', 'run', '-s', 'captures:maj'))
      )
        lancer(
          retires.length ? 'Contrôle complet (check:all)' : 'Contrôle de fin de lot (check:lot)',
          'run',
          '-s',
          retires.length ? 'check:all' : 'check:lot',
        );
    // Captures Linux créées par check:lot dans ce dossier : jamais committées (la CI crée les siennes).
    retirerCapturesLinux(join(cible, 'tests'));
    if (controles.every((c) => c.ok) && git(cible, 'status', '--porcelain').trim()) {
      git(cible, 'add', '-A');
      git(
        cible,
        '-c',
        'user.name=Kit socle',
        '-c',
        'user.email=kit@local',
        'commit',
        '-q',
        '--no-verify',
        '-m',
        'Clone : conformité et captures régénérées',
      );
    }
  }

  // 8. Rapport
  const rapport = `# Clone de « ${ancien} » : ${nom}

Créé le ${le} par \`npm run kit:cloner\` (kit ${man.version}). ${copies} fichiers copiés. Aucun lien avec l'original : c'est une application distincte, qui suivra les versions du kit (manifeste \`.kit/\` conservé).

| Point | Ce qui a été fait |
| --- | --- |
| Nom | « ${nom} », fichier livré \`${fichier}\`, \`package.json\` renommé |
| Modules | ${retires.length ? `retirés : ${retires.map((r) => r.id).join(', ')}` : 'tous gardés'} |
| Données | aucune donnée réelle copiée (elles ne sont jamais dans le dépôt) ; données de démonstration gardées |
| Comptes | ceux de la démonstration seulement ; créer les vrais comptes à l'ouverture |
| Contacts RGPD | responsable, DPO et référent accessibilité : « à confirmer » (\`src/conformite.json\`) |
| Non copiés | rapports de mise à jour, captures, documents de référence de l'original |
| Captures Linux | créées par la CI au premier envoi sur GitHub : ce premier passage « Qualité » échoue, c'est attendu ; télécharger les captures de l'artefact « qualite », les committer, puis relancer |

## Contrôles

${controles.length ? controles.map((c) => `- ${c.ok ? 'OK' : 'ÉCHEC'} : ${c.titre}`).join('\n') : '- Non lancés (--sans-controle) : `npm ci` puis `npm run check:lot`.'}
${aRecadrer.length || retires.length ? `\n## À recadrer (tâche R00)\n\n${[...aRecadrer, 'sections des modules retirés dans docs/SPEC.md, docs/BUSINESS_RULES.md, docs/DATA_MODEL.md', 'données de démonstration et tests qui citent encore ces modules'].map((x) => `- ${x}`).join('\n')}\n` : ''}
## À faire ensuite

1. Créer un dépôt vide sur GitHub, puis \`git remote add origin <adresse>\` et \`git push -u origin main\`.
2. Renseigner les contacts RGPD et le sous-titre (\`src/core/app/marque.ts\`).
${retires.length ? "3. Ouvrir le clone avec l'IA : elle commence par la tâche R00 (recadrage), puis le cadrage des nouveaux besoins.\n" : ''}`;
  ecrire(cible, 'plan/CLONE.md', rapport);
  git(cible, 'add', 'plan/CLONE.md');
  git(cible, '-c', 'user.name=Kit socle', '-c', 'user.email=kit@local', 'commit', '-q', '--no-verify', '-m', 'Clone : rapport');
  return { ancien, fichier, copies, retires: retires.map((r) => r.id), controles, aRecadrer };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const val = (o) => {
    const egal = args.find((a) => a.startsWith(`${o}=`));
    if (egal) return egal.slice(o.length + 1);
    const i = args.indexOf(o);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const libres = args.filter((a, i) => !a.startsWith('--') && !['--modules'].includes(args[i - 1]));
  const [cible, nom] = libres;
  if (!cible || !nom) {
    console.error('Usage : npm run kit:cloner -- <dossier cible> "<Nom du clone>" [--modules a,b] [--sans-controle]');
    process.exit(2);
  }
  try {
    const r = cloner({
      source: process.cwd(),
      cible: resolve(cible),
      nom,
      modules: val('--modules')
        ? val('--modules')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : null,
      controle: !args.includes('--sans-controle'),
    });
    const ko = r.controles.filter((c) => !c.ok);
    console.log(
      `[clone] « ${nom} » créé dans ${resolve(cible)} (${r.copies} fichiers${r.retires.length ? `, modules retirés : ${r.retires.join(', ')}` : ''}). Rapport : plan/CLONE.md.`,
    );
    for (const c of ko) console.log(`[clone] ÉCHEC ${c.titre} :\n${c.sortie}`);
    process.exit(ko.length ? 1 : 0);
  } catch (e) {
    console.error(`[clone] Refusé : ${e.message}`);
    process.exit(2);
  }
}
