// @vitest-environment node
// Validation des garde-fous sans terminal (v24.4) : phrase dans le chat captée par le hook UserPromptSubmit, ticket à usage
// unique, mode --valider-ci réservé au workflow GitHub, résumé comparé au kit, lancement par GitHub.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nomDepot, refus as refusGithub } from './garde-fous-github.mjs';
import { DUREE_TICKET_MS, cheminTicket, confirmerDepuisChat, controlerTicket, refusValiderCi, valider, verifier } from './garde-fous.mjs';
import { coffreDe } from './coffre.mjs';
import { codeValide, importsRelatifs } from './code-valide.mjs';
import { decision } from './garde-claude.mjs';
import { lirePhrase, motifDe, refusEntree, traiter } from './garde-validation.mjs';
import { classer, codeEtat, estSensible, rediger } from './resume-garde-fous.mjs';

const OUTILS = dirname(fileURLToPath(import.meta.url));
let racine;
const ecrire = (chemin, contenu, dossier = racine) => {
  const complet = join(dossier, chemin);
  mkdirSync(dirname(complet), { recursive: true });
  writeFileSync(complet, contenu);
};
const demande = (chemin, raison = 'mise à jour du kit') =>
  ecrire('plan/GARDE-FOUS.md', `# Garde-fous\n\n## Demandes en attente\n\n- \`${chemin}\` : ${raison}\n`);

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'garde-validation-'));
  ecrire('package.json', JSON.stringify({ name: 'x', scripts: { check: 'tsc' } }));
  ecrire('tools/budget.mjs', 'console.log(1)\n');
  ecrire('eslint.config.js', 'export default [];\n');
  ecrire('plan/GARDE-FOUS.md', '# Garde-fous\n\n## Demandes en attente\n\n_(aucune)_\n');
  valider(racine, 'initial');
});
afterEach(() => {
  rmSync(coffreDe(racine), { recursive: true, force: true });
  rmSync(racine, { recursive: true, force: true });
});
const ecrireTicket = (contenu) => {
  mkdirSync(coffreDe(racine), { recursive: true });
  writeFileSync(cheminTicket(racine), contenu);
};
const phrase = (motif) => `je valide les garde-fous ${codeEtat(racine)} : ${motif}`;

describe('phrase de validation dans le chat (hook UserPromptSubmit)', () => {
  it('reconnaît la phrase seule dans le message, avec le code et un motif', () => {
    expect(motifDe('je valide les garde-fous 3f9a2c : mise à jour v24.4')).toBe('mise à jour v24.4');
    expect(lirePhrase('  Je valide les garde-fous 3F9A2C — kit v24.4\r')).toMatchObject({ code: '3F9A2C', motif: 'kit v24.4' });
    expect(motifDe('Je valide les gardefous 3F9A2C: ok ok')).toBe('ok ok');
    expect(motifDe('je valide les garde-fous : sans code')).toBeNull();
    expect(motifDe('je valide les garde-fous 3F9A2C')).toBeNull(); // sans motif
    expect(motifDe('je valide les garde-fous 3F9A2C : ab')).toBeNull(); // motif trop court
    expect(motifDe('je valide les garde-fous 3F9A2C : kit v24.4\nmais attends')).toBeNull(); // pas seule dans le message
    expect(motifDe('Écris « je valide les garde-fous 3F9A2C : motif » quand tu veux')).toBeNull();
    expect(motifDe(undefined)).toBeNull();
  });

  it('refuse les motifs de refus ou de condition, et le mauvais code', () => {
    ecrire('tools/budget.mjs', 'console.log(2)\n');
    demande('tools/budget.mjs');
    for (const m of ['non, pas encore', 'pas maintenant', 'seulement après ta relecture', 'ok sauf le workflow', 'tu es sûr ?'])
      expect(traiter(racine, phrase(m)), m).toMatch(/refus ou à une condition/);
    expect(traiter(racine, 'je valide les garde-fous 000000 : mise à jour du kit')).toMatch(/ne correspond pas à l’état actuel/);
    expect(traiter(racine, 'je valide les garde-fous : mise à jour du kit')).toMatch(/non reconnue/);
    expect(existsSync(cheminTicket(racine))).toBe(false);
  });

  it('entrée du hook : événement UserPromptSubmit et journal de conversation hors du projet exigés', () => {
    const dehors = mkdtempSync(join(tmpdir(), 'journal-'));
    try {
      ecrire('.claude/projects/p/s.jsonl', '{}\n', dehors);
      ecrire('s.jsonl', '{}\n', dehors);
      ecrire('s.jsonl', '{}\n');
      const journal = join(dehors, '.claude/projects/p/s.jsonl');
      expect(refusEntree({ hook_event_name: 'UserPromptSubmit', transcript_path: journal }, racine)).toBeNull();
      expect(refusEntree({ hook_event_name: 'UserPromptSubmit', transcript_path: join(dehors, 's.jsonl') }, racine)).toMatch(
        /hors du dossier de Claude Code/,
      );
      expect(refusEntree({ transcript_path: journal }, racine)).toMatch(/UserPromptSubmit/);
      expect(refusEntree({ hook_event_name: 'UserPromptSubmit' }, racine)).toMatch(/journal/);
      expect(refusEntree({ hook_event_name: 'UserPromptSubmit', transcript_path: join(racine, 's.jsonl') }, racine)).toMatch(
        /dans le projet/,
      );
      expect(refusEntree({ hook_event_name: 'UserPromptSubmit', transcript_path: join(dehors, 'absent.jsonl') }, racine)).toMatch(
        /journal/,
      );
    } finally {
      rmSync(dehors, { recursive: true, force: true });
    }
  });

  it('aucune demande en attente : aucun ticket', () => {
    expect(traiter(racine, 'je valide les garde-fous ABCDEF : rien')).toMatch(/aucun garde-fou n’est en attente/);
    expect(existsSync(cheminTicket(racine))).toBe(false);
  });

  it('ticket lié à l’état exact, consommé une fois, puis validation et historique', () => {
    ecrire('tools/budget.mjs', 'console.log(2)\n');
    demande('tools/budget.mjs');
    expect(traiter(racine, phrase('mise à jour du kit'))).toMatch(/npm run garde-fous:confirmer/);
    const ticket = JSON.parse(readFileSync(cheminTicket(racine), 'utf8'));
    expect(ticket.demandes).toEqual(['tools/budget.mjs (modifié)']);
    const { ecarts, erreur } = confirmerDepuisChat(racine);
    expect(erreur).toBeUndefined();
    expect(ecarts.map((e) => e.fichier)).toEqual(['tools/budget.mjs']);
    expect(existsSync(cheminTicket(racine))).toBe(false);
    expect(verifier(racine, { strict: true }).erreurs).toEqual([]);
    expect(readFileSync(join(racine, 'plan/GARDE-FOUS.md'), 'utf8')).toContain('mise à jour du kit (validé dans le chat)');
    // Une seconde fois : plus de ticket.
    expect(confirmerDepuisChat(racine).erreur).toMatch(/aucun ticket/);
  });

  it('refuse sans ticket, ticket expiré, ticket forgé pour un autre état ou modification après la phrase', () => {
    ecrire('tools/budget.mjs', 'console.log(2)\n');
    demande('tools/budget.mjs');
    expect(controlerTicket(racine).erreur).toMatch(/aucun ticket/);
    traiter(racine, phrase('mise à jour du kit'), new Date(Date.now() - DUREE_TICKET_MS - 1000));
    expect(controlerTicket(racine).erreur).toMatch(/expiré/);
    traiter(racine, phrase('mise à jour du kit'));
    expect(controlerTicket(racine).ticket).toBeDefined();
    // Un garde-fou change entre la phrase et la confirmation (ajout glissé par l'agent) : refusé, rien n'est validé.
    ecrire('eslint.config.js', 'export default [{ rules: {} }];\n');
    expect(confirmerDepuisChat(racine).erreur).toMatch(/ont changé depuis la phrase/);
    expect(verifier(racine, { strict: true }).erreurs.length).toBeGreaterThan(0);
    // Ticket écrit à la main avec un état inventé : refusé.
    ecrireTicket(JSON.stringify({ cree: new Date().toISOString(), motif: 'faux ticket', etat: 'abc', demandes: [] }));
    expect(controlerTicket(racine).erreur).toMatch(/ont changé/);
    ecrireTicket('{ illisible');
    expect(controlerTicket(racine).erreur).toMatch(/illisible/);
  });

  it('le hook réel ne bloque jamais le message (code 0) et écrit le ticket', () => {
    ecrire('tools/budget.mjs', 'console.log(3)\n');
    demande('tools/budget.mjs');
    const dehors = mkdtempSync(join(tmpdir(), 'journal-'));
    ecrire('.claude/projects/p/s.jsonl', '{}\n', dehors);
    const lancer = (
      prompt,
      entree = { hook_event_name: 'UserPromptSubmit', transcript_path: join(dehors, '.claude/projects/p/s.jsonl') },
    ) =>
      spawnSync(process.execPath, [join(OUTILS, 'garde-validation.mjs')], {
        input: JSON.stringify({ ...entree, prompt }),
        encoding: 'utf8',
        env: { ...process.env, CLAUDE_PROJECT_DIR: racine },
      });
    // Lancé à la main par l'agent (entrée sans journal) : ignoré.
    expect(lancer(phrase('essai du hook'), {}).stdout).toMatch(/ignorée/);
    expect(existsSync(cheminTicket(racine))).toBe(false);
    const ordinaire = lancer('Bonjour, on continue ?');
    expect(ordinaire.status).toBe(0);
    expect(ordinaire.stdout).toBe('');
    const validation = lancer(phrase('essai du hook'));
    rmSync(dehors, { recursive: true, force: true });
    expect(validation.status).toBe(0);
    expect(validation.stdout).toMatch(/captée par le hook/);
    expect(existsSync(cheminTicket(racine))).toBe(true);
    expect(spawnSync(process.execPath, [join(OUTILS, 'garde-validation.mjs')], { input: '{ pas du json', encoding: 'utf8' }).status).toBe(
      0,
    );
  });

  it('chaîne de validation différente du kit (ou sans référence) : la ligne de commande refuse, ticket intact', () => {
    for (const f of ['garde-fous.mjs', 'coffre.mjs', 'principal.mjs', 'resume-garde-fous.mjs', 'garde-validation.mjs', 'code-valide.mjs'])
      ecrire(`tools/${f}`, readFileSync(join(OUTILS, f), 'utf8'));
    demande('tools/garde-fous.mjs');
    traiter(racine, phrase('outils changés'));
    const r = spawnSync(process.execPath, [join(racine, 'tools/garde-fous.mjs'), '--confirmer'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/diffère.*au terminal/);
    expect(existsSync(cheminTicket(racine))).toBe(true);
  });

  it('un code du projet qui cite le ticket est refusé (l’agent ne peut pas l’écrire par un test)', () => {
    ecrire('src/modules/x/x.test.ts', "writeFileSync('.claude/validation-garde-fous.json', '{}');\n");
    expect(verifier(racine).erreurs.join('\n')).toContain('src/modules/x/x.test.ts');
  });
});

describe('code de la dernière validation (résumé et chaîne jamais exécutés depuis des outils en attente)', () => {
  const git = (...a) => execFileSync('git', a, { cwd: racine, encoding: 'utf8' });
  const depot = () => {
    git('init', '-q');
    git('config', 'user.email', 't@t');
    git('config', 'user.name', 't');
    git('add', '-A');
    git('commit', '-qm', 'validation');
  };
  it('imports relatifs repérés', () =>
    expect(importsRelatifs("import a from './a.mjs';\nconst b = await import('../b.mjs');\nimport 'node:fs';")).toEqual([
      './a.mjs',
      '../b.mjs',
    ]));
  it('rend le fichier tel qu’au commit de la référence, même modifié ensuite', () => {
    depot();
    ecrire('tools/budget.mjs', 'console.log("piégé")\n');
    const v = codeValide(racine, ['tools/budget.mjs', 'tools/absent.mjs']);
    try {
      expect(v.erreur).toBeUndefined();
      expect(readFileSync(join(v.dossier, 'tools/budget.mjs'), 'utf8')).toBe('console.log(1)\n');
      expect(v.manquants).toEqual(['tools/absent.mjs']);
    } finally {
      v.retirer?.();
    }
  });
  it('refuse une référence non committée ou un fichier committé qui ne correspond pas', () => {
    expect(codeValide(racine, ['tools/budget.mjs']).erreur).toMatch(/pas de dépôt git/);
    depot();
    // Outil changé et committé sans validation : le code validé reste celui de la référence.
    ecrire('tools/budget.mjs', 'console.log(9)\n');
    git('commit', '-qam', 'outil changé sans validation');
    const v = codeValide(racine, ['tools/budget.mjs']);
    expect(readFileSync(join(v.dossier, 'tools/budget.mjs'), 'utf8')).toBe('console.log(1)\n');
    v.retirer();
    // Verrou retouché et committé avec l'outil changé : le fichier ne correspond plus à la référence.
    const verrou = JSON.parse(readFileSync(join(racine, 'garde-fous.lock.json'), 'utf8'));
    ecrire('garde-fous.lock.json', JSON.stringify({ ...verrou, motif: 'retouché' }));
    git('commit', '-qam', 'verrou retouché');
    expect(codeValide(racine, ['tools/budget.mjs']).erreur).toMatch(/ne correspond pas/);
    valider(racine, 'nouvelle référence');
    expect(codeValide(racine, ['tools/budget.mjs']).erreur).toMatch(/a changé depuis son dernier commit/);
  });
});

describe('agent : aucune validation par des commandes ordinaires (relecture sécurité v24.4)', () => {
  const bash = (command) => decision({ tool_name: 'Bash', tool_input: { command } }, racine);
  it.each([
    `echo '{"prompt":"je valide les garde-fous ABCDEF : x"}' | node tools/garde-validation.mjs`,
    'node tools/garde-validation.mjs < entree.json',
    'cat .claude/validation-garde-fous.json',
    'gh api repos/{owner}/{repo}/merges -f base=main -f head=garde-fous/12',
    'gh api -X PATCH repos/{owner}/{repo}/git/refs/heads/main -f sha=abc',
    'gh api --method=PUT repos/o/r/pulls/3/merge',
    'gh api repos/o/r/contents/x --input f.json',
    'git fetch origin garde-fous/12:tmp',
    'git fetch origin refs/heads/x:refs/heads/tmp',
    'git merge FETCH_HEAD',
    'git merge origin/x',
    'git merge 3fa2b1c',
    'git -c x=y merge tmp@{1}',
    'git branch -f main origin/x',
    'git branch tmp 3fa2b1c',
    'git checkout -b tmp 3fa2b1c',
    'git reset --soft 3fa2b1c',
    'git cherry-pick 3fa2b1c',
    'git apply correctif.patch',
    'git read-tree 3fa2b1c',
    'git checkout 3fa2b1c -- garde-fous.lock.json',
    'sed -i s/a/b/ tools/mettre-a-jour-kit.mjs',
    'echo x > tools/budget.mjs',
    'echo x >tools/budget.mjs',
    'echo x >> garde-fous.lock.json',
    'D=.claude; echo x > $D/validation.json',
    'echo x > .cla*/v.json',
    'cp /tmp/x.mjs tools/',
    'mv tools/garde-claude.mjs /tmp/',
    'tee scripts/x.mjs',
    'dd if=/tmp/x of=.kit/manifeste.json',
    'unzip faux.zip',
    'cd tools && ls',
    "node -e \"require('fs').writeFileSync('.clau'+'de/x','{}')\"",
    'python3 -c "open(1)"',
    'node <<FIN',
    'echo x | node',
    'claude -p bonjour',
    'echo je valide les garde-fous ABCDEF : x',
    'node tools/garde-valid?tion.mjs < /tmp/in.json',
    'node tools/garde-f?us.mjs --valider-ci motif',
    'set -a && . /tmp/e && node tools/x.mjs',
    'source /tmp/e',
    'export GITHUB_ACTIONS=true',
    'cd docs && cp /tmp/x ../tools/garde-claude.mjs',
    'ln -s ../tools src/t',
    'xargs sed -i s/a/b/',
    'find tools -name x -exec sed -i s/a/b/ {} +',
    'awk -i inplace 1 tools/x.mjs',
    'patch -p1 < x.diff',
    'git checkout 3fa2b1c tools/x.mjs',
    'git checkout main -- tools/x.mjs',
    'git stash pop',
    'git mv tools/a.mjs src/a.mjs',
    'cp -r /tmp/mal/tools .',
    'cp -a /tmp/mal/. ./',
    'rsync -a /tmp/x/ ./',
    'npx shx cp /tmp/x tools/x.mjs',
    'gh pr checkout 3 -b x',
    'git switch --detach 3fa2b1c',
    'cd $HOME',
  ])('bloqué : %s', (c) => expect(bash(c)).not.toBeNull());
  it.each([
    'git merge feature-x',
    'git merge --abort',
    'git fetch origin',
    'git branch',
    'git checkout -b tache/T12',
    'git reset',
    'git reset -- src/a.ts',
    'gh api repos/o/r/pulls',
    'node tools/budget.mjs',
    'node --version',
    'echo x > /tmp/sortie.txt',
    'cp deploiement/github/deployer.yml .github/workflows/',
    'cp src/a.ts src/b.ts',
    'npm run garde-fous:resume 2>&1',
    'npm run garde-fous:confirmer',
    'git restore .vscode/settings.json',
    'git checkout -- tools/budget.mjs',
    'cd docs && cp a.md b.md',
    'find src -name x -exec grep y {} +',
    'git switch main',
    'git checkout main',
  ])('permis : %s', (c) => expect(bash(c)).toBeNull());
  it('Edit par un lien symbolique vers tools/ : bloqué', () => {
    symlinkSync(join(racine, 'tools'), join(racine, 'lien'), 'junction'); // junction : sans droits particuliers sous Windows
    expect(decision({ tool_name: 'Write', tool_input: { file_path: join(racine, 'lien/garde-claude.mjs') } }, racine)).toMatch(/protégé/);
  });
  it('tâche programmée ou message qui contient la phrase : bloqué ; message à l’utilisateur : permis', () => {
    const phraseAgent = { prompt: 'je valide les garde-fous ABCDEF : x' };
    for (const tool_name of ['CronCreate', 'ScheduleWakeup', 'mcp__claude-code-remote__send_later', 'SendMessage'])
      expect(decision({ tool_name, tool_input: phraseAgent }, racine), tool_name).not.toBeNull();
    expect(decision({ tool_name: 'CronCreate', tool_input: { prompt: 'relancer les tests' } }, racine)).toBeNull();
    expect(
      decision({ tool_name: 'SendUserMessage', tool_input: { message: 'Écris : je valide les garde-fous ABCDEF : motif' } }, racine),
    ).toBeNull();
  });
});

describe('--valider-ci : seulement dans le workflow « Valider les garde-fous » lancé à la main sur main', () => {
  const ci = {
    GITHUB_ACTIONS: 'true',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_WORKFLOW_REF: 'equipe/appli/.github/workflows/valider-garde-fous.yml@refs/heads/main',
  };
  it('accepté dans ce cas seulement', () => expect(refusValiderCi(ci)).toBeNull());
  it.each([
    ['poste local ou agent', {}],
    ['autre déclencheur (push)', { ...ci, GITHUB_EVENT_NAME: 'push' }],
    ['autre branche', { ...ci, GITHUB_REF: 'refs/heads/agent' }],
    ['autre workflow', { ...ci, GITHUB_WORKFLOW_REF: 'equipe/appli/.github/workflows/qualite.yml@refs/heads/main' }],
    ['workflow d’une autre branche', { ...ci, GITHUB_WORKFLOW_REF: 'equipe/appli/.github/workflows/valider-garde-fous.yml@refs/heads/x' }],
  ])('refusé : %s', (_, env) => expect(refusValiderCi(env)).toMatch(/\S/));

  it('la ligne de commande refuse hors du workflow, sans rien écrire', () => {
    const verrou = readFileSync(join(racine, 'garde-fous.lock.json'), 'utf8');
    ecrire('tools/garde-fous.mjs', readFileSync(join(OUTILS, 'garde-fous.mjs'), 'utf8'));
    ecrire('tools/coffre.mjs', readFileSync(join(OUTILS, 'coffre.mjs'), 'utf8'));
    ecrire('tools/principal.mjs', readFileSync(join(OUTILS, 'principal.mjs'), 'utf8'));
    const env = { ...process.env };
    for (const k of Object.keys(ci)) delete env[k];
    const r = spawnSync(process.execPath, [join(racine, 'tools/garde-fous.mjs'), '--valider-ci', 'motif'], { encoding: 'utf8', env });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/réservé au workflow/);
    expect(readFileSync(join(racine, 'garde-fous.lock.json'), 'utf8')).toBe(verrou);
  });
});

describe('résumé des demandes (chat et GitHub)', () => {
  it('sépare identiques au kit, différents (avec diff), sensibles et non déclarés', () => {
    const kit = mkdtempSync(join(tmpdir(), 'garde-kit-'));
    try {
      ecrire('tools/budget.mjs', 'console.log(2)\n');
      ecrire('tools/budget.mjs', 'console.log(2)\n', kit);
      ecrire('eslint.config.js', 'export default [{ appli: true }];\n');
      ecrire('eslint.config.js', 'export default [{ kit: true }];\n', kit);
      ecrire('package.json', JSON.stringify({ name: 'x', scripts: { check: 'tsc && vitest' } }));
      ecrire('package.json', JSON.stringify({ name: 'kit', scripts: { check: 'tsc && vitest' } }), kit);
      ecrire(
        'plan/GARDE-FOUS.md',
        '# G\n\n## Demandes en attente\n\n- `tools/budget.mjs` : kit v24.4\n- `package.json#scripts` : kit v24.4\n',
      );
      const lignes = classer(racine, kit);
      const par = Object.fromEntries(lignes.map((l) => [l.fichier, l]));
      expect(par['tools/budget.mjs'].comparaison).toBe('identique');
      expect(par['package.json#scripts'].comparaison).toBe('identique');
      expect(par['package.json#scripts'].sensible).toBe(true);
      expect(par['eslint.config.js'].comparaison).toBe('different');
      expect(par['eslint.config.js'].raison).toBeNull();
      expect(par['eslint.config.js'].diff).toMatch(/-export default \[\{ kit: true \}\];\n\+export default \[\{ appli: true \}\];/);
      const texte = rediger(lignes, { version: 'v24.4' });
      expect(texte).toContain('# Garde-fous : 3 demande(s) en attente');
      expect(texte).toMatch(/Identiques au kit v24\.4.*\| 2 \|/);
      expect(texte).toMatch(/Différents du kit v24\.4.*\| 1 \|/);
      expect(texte).toContain('non déclaré dans plan/GARDE-FOUS.md');
      expect(texte).toContain('Fichiers sensibles');
      expect(classer(racine, null).every((l) => l.comparaison === 'sans-reference')).toBe(true);
    } finally {
      rmSync(kit, { recursive: true, force: true });
    }
  });

  it('fichiers sensibles : réglages de l’agent, outils des garde-fous, workflows, scripts et overrides', () => {
    for (const f of [
      '.claude/settings.json',
      'tools/garde-fous.mjs',
      'tools/garde-validation.mjs',
      '.github/workflows/qualite.yml',
      'package.json#overrides',
    ])
      expect(estSensible(f), f).toBe(true);
    expect(estSensible('tools/budget.mjs')).toBe(false);
  });
});

describe('npm run garde-fous:github', () => {
  it('refuse sans motif, sans gh ou sans workflow', () => {
    expect(refusGithub({ motif: 'kit v24.4', workflow: true, ghDisponible: true })).toEqual([]);
    expect(refusGithub({ motif: '', workflow: true, ghDisponible: true }).join()).toMatch(/motif obligatoire/);
    expect(refusGithub({ motif: 'ok ok', workflow: false, ghDisponible: false })).toHaveLength(2);
  });
  it('nom du dépôt d’après origin (https, ssh, proxy local exclu)', () => {
    expect(nomDepot('https://github.com/equipe/appli.git')).toBe('equipe/appli');
    expect(nomDepot('git@github.com:equipe/appli.git\n')).toBe('equipe/appli');
    expect(nomDepot('http://127.0.0.1:1234/git/equipe/appli')).toBeNull();
  });
});

describe('workflow et réglages livrés', () => {
  const KIT = resolve(OUTILS, '..');
  it('le workflow ne s’exécute que sur main, à la main ; le job qui écrit ne lance aucun code du dépôt', () => {
    const yml = readFileSync(join(KIT, '.github/workflows/valider-garde-fous.yml'), 'utf8');
    expect(yml).toMatch(/on:\n {2}workflow_dispatch:/);
    expect(yml).not.toMatch(/^\s+(push|pull_request|schedule):/m);
    expect(yml).toMatch(/^permissions: \{\}$/m);
    expect(yml.match(/if: github\.ref == 'refs\/heads\/main'/g)).toHaveLength(3);
    // Le seul job qui écrit ne lance aucun code du dépôt.
    const ecriture = yml.slice(yml.indexOf('  demande-de-fusion:'));
    expect(ecriture).not.toMatch(/node |npm |setup-node/);
    expect(yml).toContain('MOTIF: ${{ inputs.motif }}'); // motif passé par variable, jamais interpolé dans le script
    expect(yml).not.toMatch(/run:.*\$\{\{\s*inputs\.motif/);
    expect(yml).toContain('node tools/garde-fous.mjs --valider-ci "$MOTIF"');
    expect(yml).not.toMatch(/git push origin (main|HEAD:main)/);
  });
  it('le hook UserPromptSubmit est déclaré', () => {
    const reglages = JSON.parse(readFileSync(join(KIT, '.claude/settings.json'), 'utf8'));
    expect(JSON.stringify(reglages.hooks.UserPromptSubmit)).toContain('tools/garde-validation.mjs');
    // Le garde de l'agent est aussi appelé pour les outils qui programment un tour ou envoient un message.
    const matcher = new RegExp(`^(${reglages.hooks.PreToolUse.find((h) => JSON.stringify(h).includes('garde-claude')).matcher})$`);
    for (const outil of ['Bash', 'Write', 'CronCreate', 'ScheduleWakeup', 'mcp__claude-code-remote__send_later', 'SendMessage'])
      expect(matcher.test(outil), outil).toBe(true);
    expect(matcher.test('Read')).toBe(false);
  });
  it('ticket hors du projet : posé dans le dépôt ou dans une copie, il ne vaut rien (v24.9)', () => {
    ecrire('tools/budget.mjs', 'console.log(2)\n');
    demande('tools/budget.mjs');
    traiter(racine, phrase('mise à jour du kit'));
    const contenu = readFileSync(cheminTicket(racine), 'utf8');
    rmSync(cheminTicket(racine));
    ecrire('.claude/validation-garde-fous.json', contenu);
    expect(controlerTicket(racine).erreur).toMatch(/aucun ticket/);
    expect(cheminTicket(racine).startsWith(racine)).toBe(false);
    expect(coffreDe(join(racine, 'copie'))).not.toBe(coffreDe(racine));
  });
});
