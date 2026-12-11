// Fusion d'une vague de construction parallèle (v17). Lancé par l'orchestrateur dans l'arbre principal, jamais par
// un Constructeur. `npm run construire:fusionner -- F02 F03`
//
// Pour chaque tâche, dans l'ordre de plan/PROGRESS.md :
//   1. la branche tache/<id> doit exister, porter du travail propre et ne toucher que le périmètre de la tâche (son
//      module, ses tests E2E nouveaux, son fragment de journal plan/journal/<id>.md, la documentation de docs/ hors
//      docs/socle/, docs/conformite/ et docs/SPEC.md, et les fichiers communs où elle ne fait qu'ajouter des lignes) ;
//      jamais plan/PROGRESS.md, plan/JOURNAL.md ni un garde-fou. Tâche Expert ou qui touche le socle : refusée
//      (toujours en séquentiel) ;
//   2. fusion (--no-ff) ; un conflit sur un fichier commun où les deux côtés n'ont fait qu'ajouter des lignes est
//      résolu en gardant les deux ajouts ; tout autre conflit annule la fusion : la tâche est à refaire en séquentiel.
// Puis contrôle complet (`npm run check:tache -- --complet`, puis `npm run e2e`) sur l'arbre fusionné. Seulement s'il est vert :
// fragments de journal ajoutés à plan/JOURNAL.md, tâches cochées dans plan/PROGRESS.md, commit. S'il est rouge :
// rien n'est coché ; corriger, puis relancer la même commande (les fusions déjà faites sont reconnues).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estProtege } from './verification-tache.mjs';
import { lotsDeProgress } from './tracabilite.mjs';
import { fichiersDesTaches, lireTache, normaliserId } from './vagues.mjs';

/** Fichiers communs où plusieurs tâches ajoutent des lignes (registre des modules, matrice des droits, décisions). */
export const COMMUNS_A_AJOUTS = [
  'src/modules/index.ts',
  'src/core/auth/permissions.test.ts',
  'src/core/storage/initialisation.test.ts', // fichiers de données attendus : une ligne par collection d'un nouveau module
  'docs/DECISIONS.md',
  'plan/BLOCKERS.md',
];
const INTERDITS = ['plan/PROGRESS.md', 'plan/JOURNAL.md', 'plan/GARDE-FOUS.md', 'garde-fous.lock.json'];
export const BRANCHE = (id) => `tache/${id}`;
export const FRAGMENT = (id) => `plan/journal/${id}.md`;

/**
 * Fichiers hors du périmètre d'une tâche. `changes` : [{ statut: 'A'|'M'|'D'|…, chemin }] depuis la base de la branche.
 * `tache` : résultat de lireTache (modules, fichiersSocle).
 */
export function horsPerimetre(changes, tache) {
  const modules = tache.modules.filter((m) => !m.startsWith('?')).map((m) => `src/modules/${m.toLowerCase()}/`);
  return changes
    .filter(({ statut, chemin: brut }) => {
      // Comparaisons en minuscules : sur Windows et macOS, « docs/Socle/ » est « docs/socle/ ».
      const chemin = brut.toLowerCase();
      if (INTERDITS.some((i) => i.toLowerCase() === chemin)) return true;
      if (chemin === FRAGMENT(tache.id).toLowerCase()) return false;
      if (estProtege(brut) || estProtege(chemin)) return true;
      if (modules.some((m) => chemin.startsWith(m))) return false;
      if (COMMUNS_A_AJOUTS.some((c) => c.toLowerCase() === chemin)) return false;
      const id = tache.id.toLowerCase();
      if (chemin.startsWith(`plan/tasks/${id}-`) || chemin === `plan/tasks/${id}.md`) return false;
      if (chemin.startsWith('tests/e2e/') && statut === 'A') return false;
      if (/^docs\/(?!socle\/|conformite\/)/.test(chemin) && chemin !== 'docs/SPEC.md') return false;
      return true;
    })
    .map((c) => c.chemin);
}

/** Fichiers communs dont la branche retire des lignes (seuls des ajouts y sont permis). `numstat` : sortie de git diff --numstat. */
export function retraitsDansCommuns(numstat) {
  return numstat
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .filter(([, retirees, chemin]) => COMMUNS_A_AJOUTS.includes(chemin) && retirees !== '0')
    .map(([, , chemin]) => chemin);
}

/**
 * Fusion de deux séries d'ajouts : fusion à 3 versions (git merge-file --diff3), puis chaque zone en conflit doit être,
 * des deux côtés, la base plus des lignes ajoutées avant ou après. Résultat : base + ajouts de « nous » + ajouts de
 * « eux », zone par zone. Sinon null (vrai conflit).
 */
export function unionAjouts(base, nous, eux) {
  const dossier = mkdtempSync(join(tmpdir(), 'union-'));
  try {
    // Fin de ligne finale ajoutée puis retirée : git merge-file la traite comme une ligne à part entière.
    const f = (n, c) => (writeFileSync(join(dossier, n), c.endsWith('\n') ? c : `${c}\n`), join(dossier, n));
    const r = spawnSync(
      'git',
      ['merge-file', '-p', '--diff3', '-L', 'nous', '-L', 'base', '-L', 'eux', f('n', nous), f('b', base), f('e', eux)],
      {
        encoding: 'utf8',
      },
    );
    if (r.error || r.status === null || r.status < 0 || r.status > 127) return null;
    const lignes = r.stdout.split('\n');
    const sortie = [];
    for (let i = 0; i < lignes.length; i++) {
      if (!lignes[i].startsWith('<<<<<<< ')) {
        sortie.push(lignes[i]);
        continue;
      }
      const cotes = { n: [], b: [], e: [] };
      let zone = cotes.n;
      for (i++; i < lignes.length && !lignes[i].startsWith('>>>>>>> '); i++) {
        if (lignes[i].startsWith('||||||| ')) zone = cotes.b;
        else if (lignes[i] === '=======') zone = cotes.e;
        else zone.push(lignes[i]);
      }
      const ajouts = (cote) => {
        if (cotes.b.every((l, k) => cote[k] === l)) return { avant: [], apres: cote.slice(cotes.b.length) };
        if (cotes.b.every((l, k) => cote[cote.length - cotes.b.length + k] === l))
          return { avant: cote.slice(0, cote.length - cotes.b.length), apres: [] };
        return null;
      };
      const an = cotes.n.length >= cotes.b.length ? ajouts(cotes.n) : null;
      const ae = cotes.e.length >= cotes.b.length ? ajouts(cotes.e) : null;
      if (!an || !ae) return null;
      // Même ligne ajoutée des deux côtés (bloc qui commence pareil) : ambigu, à refaire en séquentiel.
      const deNous = new Set([...an.avant, ...an.apres].filter((l) => l.trim()));
      if ([...ae.avant, ...ae.apres].some((l) => deNous.has(l))) return null;
      sortie.push(...an.avant, ...ae.avant, ...cotes.b, ...an.apres, ...ae.apres);
    }
    const texte = sortie.join('\n');
    return nous.endsWith('\n') ? texte : texte.replace(/\n$/, '');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Coche une tâche dans PROGRESS.md (date + résumé). */
export function cocher(progress, id, resume, date) {
  const re = new RegExp(`^(\\s*-\\s*)\\[ \\](\\s*\\*\\*${id.replace(/[-]/g, '\\-')}\\*\\*.*)$`, 'im');
  if (!re.test(progress)) throw new Error(`${id} introuvable ou déjà cochée dans plan/PROGRESS.md.`);
  return progress.replace(re, (_, a, b) => `${a}[x]${b} — ${date} : ${resume} (construction parallèle)`);
}

/** Fragment de journal : lignes à ajouter au journal, et résumé (ligne « Résumé : … ») pour la case cochée. */
export function lireFragment(texte, id) {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim() && !/^#/.test(l));
  const resume = lignes.find((l) => /^Résumé\s*:/i.test(l))?.replace(/^Résumé\s*:\s*/i, '') ?? 'réalisée';
  const journal = lignes.filter((l) => !/^Résumé\s*:/i.test(l));
  const cite = new RegExp(`(?<![A-Za-z0-9-])${id.replace(/-/g, '\\-')}(?![A-Za-z0-9]|-corr)`, 'i');
  const etrangere = journal.find((l) => !cite.test(l));
  if (etrangere) throw new Error(`${FRAGMENT(id)} : ligne qui ne cite pas ${id} (« ${etrangere} »).`);
  if (!journal.some((l) => /Skills?\s*:/i.test(l))) throw new Error(`${FRAGMENT(id)} : ligne « Skills : … » absente.`);
  return { resume, journal };
}

const git = (racine, ...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitOk = (racine, ...args) => spawnSync('git', args, { cwd: racine, encoding: 'utf8' }).status === 0;

function controleComplet(racine) {
  const npm = (args) => spawnSync('npm', args, { cwd: racine, stdio: 'inherit', shell: process.platform === 'win32' }).status === 0;
  return npm(['run', 'check:tache', '--', '--complet']) && npm(['run', 'e2e']);
}

/** Vrai si la tâche a déjà été fusionnée par cet outil (commit « Fusion <id> … » dans l'historique). */
const dejaFusionnee = (racine, id) =>
  git(racine, 'log', '--format=%s', 'HEAD')
    .split('\n')
    .some((s) => s.startsWith(`Fusion ${id} (construction parallèle`));

/** Fusion d'une vague. Renvoie { fusionnees, refusees: [{ id, raison }], controle: true|false|null }. */
export function fusionner(racine, ids, { controle = controleComplet, date = new Date().toISOString().slice(0, 10) } = {}) {
  if (git(racine, 'status', '--porcelain')) throw new Error('Arbre principal non commité : committez avant de fusionner.');
  const courante = git(racine, 'rev-parse', '--abbrev-ref', 'HEAD');
  if (courante.startsWith('tache/')) throw new Error(`À lancer depuis la branche principale, pas depuis ${courante}.`);
  const progress = readFileSync(join(racine, 'plan', 'PROGRESS.md'), 'utf8');
  const fichiers = fichiersDesTaches(progress);
  const ordre = [...fichiers.keys()].map(normaliserId);
  const cochees = new Set(lotsDeProgress(progress).flatMap((l) => l.taches.filter((t) => t.cochee).map((t) => normaliserId(t.id))));
  const demandees = [...new Set(ids.map(normaliserId))].sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b));
  const fusionnees = [];
  const refusees = [];
  const refuser = (id, raison) => refusees.push({ id, raison });
  // Commit d'une fusion ; en cas d'échec (hook de commit, par exemple), la fusion est annulée proprement.
  const committer = (id, message) => {
    try {
      git(racine, 'commit', '-m', message);
      fusionnees.push(id);
    } catch (e) {
      if (gitOk(racine, 'rev-parse', '--verify', '--quiet', 'MERGE_HEAD')) git(racine, 'merge', '--abort');
      else git(racine, 'reset', '-q', '--hard', 'HEAD');
      refuser(
        id,
        `commit de la fusion refusé (${String(e.stderr || e.message)
          .trim()
          .split('\n')
          .pop()})`,
      );
    }
  };
  for (const id of demandees) {
    const original = [...fichiers.keys()].find((k) => normaliserId(k) === id);
    if (!original) {
      refuser(id, 'tâche absente de plan/PROGRESS.md');
      continue;
    }
    if (cochees.has(id)) {
      refuser(id, 'tâche déjà cochée');
      continue;
    }
    if (dejaFusionnee(racine, id)) {
      // Fusion faite lors d'un passage précédent (contrôle rouge) : son fragment doit être là.
      if (existsSync(join(racine, FRAGMENT(id)))) fusionnees.push(id);
      else refuser(id, `fusionnée mais fragment ${FRAGMENT(id)} absent`);
      continue;
    }
    if (!gitOk(racine, 'rev-parse', '--verify', '--quiet', BRANCHE(id))) {
      refuser(id, `branche ${BRANCHE(id)} absente`);
      continue;
    }
    if (git(racine, 'rev-list', '--count', `HEAD..${BRANCHE(id)}`) === '0') {
      refuser(id, `branche ${BRANCHE(id)} sans travail propre (aucun commit au-delà de l'arbre principal)`);
      continue;
    }
    const tache = lireTache(id, readFileSync(join(racine, fichiers.get(original)), 'utf8'));
    if (tache.toucheSocle || tache.expert) {
      refuser(id, tache.expert ? 'tâche Expert : à faire en séquentiel' : 'tâche qui touche le socle : à faire en séquentiel');
      continue;
    }
    const changes = git(racine, 'diff', '--name-status', '--no-renames', `HEAD...${BRANCHE(id)}`)
      .split('\n')
      .filter(Boolean)
      .map((l) => ({ statut: l[0], chemin: l.split('\t')[1] }));
    const hors = horsPerimetre(changes, tache);
    if (hors.length) {
      refuser(id, `hors du périmètre de la tâche : ${hors.join(', ')}`);
      continue;
    }
    const retraits = retraitsDansCommuns(git(racine, 'diff', '--numstat', '--no-renames', `HEAD...${BRANCHE(id)}`));
    if (retraits.length) {
      refuser(id, `lignes retirées dans un fichier commun (seuls des ajouts y sont permis) : ${retraits.join(', ')}`);
      continue;
    }
    try {
      lireFragment(git(racine, 'show', `${BRANCHE(id)}:${FRAGMENT(id)}`), id);
    } catch (e) {
      refuser(id, e.stderr ? `fragment de journal ${FRAGMENT(id)} absent` : e.message);
      continue;
    }
    if (gitOk(racine, 'merge', '--no-ff', '--no-commit', BRANCHE(id))) {
      committer(id, `Fusion ${id} (construction parallèle)`);
      continue;
    }
    const enConflit = git(racine, 'diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
    let resolu = enConflit.length > 0 && enConflit.every((f) => COMMUNS_A_AJOUTS.includes(f));
    if (resolu)
      for (const f of enConflit) {
        const version = (n) => (gitOk(racine, 'cat-file', '-e', `:${n}:${f}`) ? git(racine, 'show', `:${n}:${f}`) : '');
        const union = unionAjouts(version(1), version(2), version(3));
        if (union === null) {
          resolu = false;
          break;
        }
        writeFileSync(join(racine, f), `${union}\n`);
        git(racine, 'add', f);
      }
    if (!resolu) {
      if (gitOk(racine, 'rev-parse', '--verify', '--quiet', 'MERGE_HEAD')) git(racine, 'merge', '--abort');
      else git(racine, 'reset', '-q', '--hard', 'HEAD');
      refuser(id, `conflit à la fusion (${enConflit.join(', ') || 'fusion impossible'}) : à refaire en séquentiel`);
      continue;
    }
    committer(id, `Fusion ${id} (construction parallèle, ajouts communs réunis)`);
  }
  if (!fusionnees.length) return { fusionnees, refusees, controle: null };
  if (!controle(racine)) return { fusionnees, refusees, controle: false };
  // Contrôle vert : journal et cases cochées, dans l'ordre du plan ; tout ou rien.
  try {
    const fragments = fusionnees.map((id) => ({ id, ...lireFragment(readFileSync(join(racine, FRAGMENT(id)), 'utf8'), id) }));
    let p = readFileSync(join(racine, 'plan', 'PROGRESS.md'), 'utf8');
    const cheminJournal = join(racine, 'plan', 'JOURNAL.md');
    let journal = existsSync(cheminJournal) ? readFileSync(cheminJournal, 'utf8') : '# Journal\n';
    for (const f of fragments) {
      journal = `${journal.trimEnd()}\n${f.journal.join('\n')}\n`;
      p = cocher(
        p,
        [...fichiers.keys()].find((k) => normaliserId(k) === f.id),
        f.resume,
        date,
      );
    }
    writeFileSync(join(racine, 'plan', 'PROGRESS.md'), p);
    writeFileSync(cheminJournal, journal);
    for (const f of fragments) git(racine, 'rm', '-q', FRAGMENT(f.id));
    git(racine, 'add', 'plan/PROGRESS.md', 'plan/JOURNAL.md');
    git(racine, 'commit', '-m', `Vague ${fusionnees.join(', ')} : fusion vérifiée (check:tache --complet et e2e verts)`);
  } catch (e) {
    git(racine, 'reset', '-q', '--hard', 'HEAD');
    throw new Error(`cases non cochées, état remis comme après les fusions : ${e.message}`);
  }
  return { fusionnees, refusees, controle: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  try {
    if (!ids.length) throw new Error('Usage : npm run construire:fusionner -- F02 F03');
    const r = fusionner(process.cwd(), ids);
    for (const id of r.fusionnees) console.log(`[fusion] ${id} : fusionnée`);
    for (const { id, raison } of r.refusees) console.log(`[fusion] ${id} : REFUSÉE (${raison}) : à refaire en séquentiel`);
    if (r.controle === false) {
      console.error(
        '[fusion] Contrôle complet ROUGE sur l’arbre fusionné : rien n’est coché. Corrigez, committez, puis relancez la même commande.',
      );
      process.exit(1);
    }
    if (r.controle) console.log(`[fusion] Contrôle complet vert : ${r.fusionnees.join(', ')} cochée(s) et journalisée(s).`);
    process.exit(r.refusees.length ? 2 : 0);
  } catch (e) {
    console.error(`[fusion] ${e.message}`);
    process.exit(1);
  }
}
