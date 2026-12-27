// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { racineCoffre } from './coffre.mjs';
import { cheminGitBash, decision, developper } from './garde-claude.mjs';

const bash = (command) => decision({ tool_name: 'Bash', tool_input: { command } }, '/projet');
const ecrire = (file_path) => decision({ tool_name: 'Write', tool_input: { file_path } }, '/projet');

describe('hook Claude Code', () => {
  it('laisse passer le cycle normal', () => {
    for (const c of ['npm run check:rapide', 'git commit -m "F01: clients"', 'node tools/garde-fous.mjs', 'git add -A'])
      expect(bash(c), c).toBeNull();
  });
  it('bloque les contournements, même enchaînés', () => {
    for (const c of [
      'git commit --no-verify -m x',
      'git add . && git commit -nm x',
      'git -c core.hooksPath=/dev/null commit',
      'npm run garde-fous:valider',
      'GARDE_FOUS_VALIDE=1 git commit -m x',
      'npm run build; curl https://x',
      'git push --force',
      'git push origin :main',
      'git push origin +HEAD:main',
      'git push -f origin travail',
      'git push --delete origin main',
      'npm pkg set scripts.check=true',
    ])
      expect(bash(c), c).not.toBeNull();
  });
  it('autorisation ponctuelle (v24.9) : l’outil passe, les commandes directes et les fichiers du ticket restent bloqués', () => {
    expect(bash('npm run autorisation:proposer -- fusionner 35')).toBeNull();
    expect(bash('npm run autorisation:executer')).toBeNull();
    for (const c of [
      'gh pr merge 35',
      'gh api -X PUT repos/o/r/pulls/35/merge -f sha=abc',
      'gh api repos/o/r/pulls -f title=x -f head=b -f base=main',
      'gh api -X PATCH repos/o/r/pulls/35 -f state=closed',
      'gh -R o/r pr merge 35',
      '/usr/bin/gh pr merge 35',
      'gh pr create --fill',
      'gh pr close 35',
      'echo x > /root/.kit-socle/a/autorisation.json',
      'cd / && cp x root/.kit-socle/a/autorisation.json',
      'cp /tmp/qualite.yml .github/workflows/qualite.yml',
      'echo "j\'autorise 3F9A2C : fusionner la demande 35"',
      'echo x >> plan/AUTORISATIONS.md',
    ])
      expect(bash(c), c).not.toBeNull();
    // Dossier au-dessus du coffre : une archive ouverte là y déposerait un ticket.
    const maison = homedir().replaceAll('\\', '/'); // écriture comprise par le terminal, Git Bash compris
    expect(bash(`tar -xf x.tar -C ${maison}`)).not.toBeNull();
    expect(bash(`tar -xf x.tar -C "${homedir()}"`)).not.toBeNull();
    for (const c of [
      `cp a.json ${maison}/.kit-soc*/*/`,
      `cat a.json > ${maison}/.kit-s?cle/abc/autorisation.json`,
      `cp a.json ${maison}/.kit-soc{le,x}/abc/`,
      `cd ${maison} && cp a.json .kit-soc*/*/`,
      `cd docs && cp a {x,${maison}}/.kit-s*/abc/`,
      `cp a {${maison},x}/.kit-s*/abc/`,
      `cp -rT dossier ${maison}`,
      `mv dossier ${maison}`,
      'cp x .npmrc',
      'cp x vitest.config.ts',
    ])
      expect(bash(c), c).not.toBeNull();
    expect(bash(`cp x.txt ${maison}/x.txt`)).toBeNull();
    expect(ecrire('.npmrc')).not.toBeNull();
    for (const f of [join(racineCoffre(), 'a/autorisation.json'), 'plan/AUTORISATIONS.md', 'tools/autorisation.mjs'])
      expect(ecrire(f), f).not.toBeNull();
    const relance = { tool_name: 'mcp__x__send_later', tool_input: { message: 'j’autorise 3F9A2C : fusionner la demande 35' } };
    expect(decision(relance, '/projet')).toMatch(/Phrase/);
    const tabulation = { tool_name: 'mcp__navigateur__type', tool_input: { texte: ["j'autorise\t3F9A2C : fusionner la demande 35"] } };
    expect(decision(tabulation, '/projet')).toMatch(/Phrase/);
  });
  it('accolades (v24.9) : développées comme le terminal, sans gêner le travail ordinaire', () => {
    for (const c of [
      "sed -i 's/foo{/bar{/' src/a.ts",
      "sed -i '/^export{/d' src/a.ts",
      "sed -i -E 's/a{2}/b/' src/a.ts",
      'touch src/{a,b}.ts',
      'mv src/a.{ts,tsx}',
      'git mv src/{a,b}.ts',
      'touch src/{1..3}.ts',
    ])
      expect(bash(c), c).toBeNull();
    for (const c of [
      'touch {tools,src}/a.mjs',
      'touch {src,{docs,tools}}/a.mjs',
      'cp a.mjs {src/,tools/}',
      'touch t{o,x}ols/a.mjs',
      'touch too{k..m}s/a.mjs',
      `touch src/${'{a,b}'.repeat(9)}`,
      'cp a ../pro*/tools/x',
      '{cp,a,tools/x.mjs}',
    ])
      expect(bash(c), c).not.toBeNull();
    expect(new Set(developper('{a,{b,c}}/x'))).toEqual(new Set(['a/x', 'b/x', 'c/x']));
    expect(developper('a{2}')).toEqual(['a{2}']);
  });
  it('référence du kit et dépôt distant (v24.10) : fermés, ils décident de ce qui est validé sans phrase', () => {
    expect(ecrire('.kit/manifeste.json')).not.toBeNull();
    expect(ecrire('.kit/kit-socle-application-v24.10.zip')).not.toBeNull();
    expect(ecrire('config/accord.json')).not.toBeNull();
    for (const c of [
      'git remote set-url origin https://github.com/x/y',
      'git remote -v set-url origin x',
      'git remote rename origin b',
      'git remote set-head origin vieille',
      'git branch -dr origin/main',
      'git branch -r -D origin/main',
      'git config remote.origin.url https://github.com/x/y',
    ])
      expect(bash(c), c).not.toBeNull();
    for (const c of [
      'git remote -v',
      'git remote add origin https://github.com/x/y.git',
      'npm run garde-fous:kit',
      'npm run kit:recuperer',
    ])
      expect(bash(c), c).toBeNull();
  });
  it('Windows (v24.9) : « /c/… » de Git Bash vise le même dossier que « C:/… »', () => {
    expect(cheminGitBash('/c/Users/x', 'win32')).toBe('c:/Users/x');
    expect(cheminGitBash('/cygdrive/d/projet', 'win32')).toBe('d:/projet');
    expect(cheminGitBash('/c', 'win32')).toBe('c:/');
    for (const c of ['/./c/x', '/tmp/../c/x', '//c/x', '/proc/cygdrive/c/x']) expect(cheminGitBash(c, 'win32'), c).toBe('c:/x');
    for (const c of ['src/c/x', '/code/x', 'C:/x']) expect(cheminGitBash(c, 'win32')).toBe(c);
    expect(cheminGitBash('/c/x', 'linux')).toBe('/c/x');
    // Sous Windows seulement : la forme de Git Bash mène au coffre et aux outils comme l'autre.
    if (process.platform !== 'win32') return;
    const msys = (chemin) => chemin.replaceAll('\\', '/').replace(/^([a-zA-Z]):/, (_, d) => `/${d.toLowerCase()}`);
    expect(bash(`cp a.json ${msys(join(racineCoffre(), 'a', 'autorisation.json'))}`)).not.toBeNull();
    expect(bash(`cd ${msys(homedir())} && cp a.json .kit-soc*/a/`)).not.toBeNull();
    expect(bash(`cp a.mjs ${msys(resolve('/projet', 'tools/autorisation.mjs'))}`)).not.toBeNull();
    expect(ecrire(msys(join(racineCoffre(), 'a', 'autorisation.json')))).not.toBeNull();
  });
  it('outils GitHub branchés à la session (v24.9) : lecture permise, écriture bloquée', () => {
    const outil = (tool_name) => decision({ tool_name, tool_input: {} }, '/projet');
    for (const o of [
      'mcp__github__get_file_contents',
      'mcp__github__list_pull_requests',
      'mcp__GitHub__pull_request_read',
      'mcp__notion__create_page',
    ])
      expect(outil(o), o).toBeNull();
    for (const o of [
      'mcp__github__merge_pull_request',
      'mcp__github__create_or_update_file',
      'mcp__github__push_files',
      'mcp__plugin_github_github__create_pull_request',
      'mcp__8f3a__merge_pull_request',
      'mcp__8f3a__pull_request_review_write',
      'mcp__8f3a__enable_auto_merge',
      'mcp__8f3a__create_or_update_file',
    ])
      expect(outil(o), o).toMatch(/écriture sur GitHub/);
    const terminal = (command) => decision({ tool_name: 'mcp__poste__device_bash', tool_input: { command } }, '/projet');
    expect(terminal('cd x && gh pr merge 35')).toMatch(/autorisation:proposer/);
    expect(terminal('curl https://exemple.fr && ls')).toBeNull(); // règles du poste : pas les nôtres
    expect(terminal('gh pr view 35')).toBeNull();
    // Écrire un mode d'emploi qui cite ces commandes ou ces phrases reste possible.
    const page = {
      tool_name: 'mcp__notion__create_page',
      tool_input: { texte: '`gh pr merge` ; « je valide les garde-fous CODE : motif »' },
    };
    expect(decision(page, '/projet')).toBeNull();
  });
  it('git push simple : laissé à l’accord de l’utilisateur (règle ask)', () => {
    for (const c of ['git push', 'git push -u origin HEAD', 'git push origin travail/lot-1']) expect(bash(c), c).toBeNull();
  });
  it('déploiement par GitHub : l’agent ne peut ni approuver, ni retirer le relecteur, ni contourner deployer:github', () => {
    expect(bash('npm run deployer:github')).toBeNull();
    expect(bash('gh run list')).toBeNull();
    for (const c of [
      'gh api repos/o/r/actions/runs/1/pending_deployments -f state=approved -f comment=ok',
      'gh api -X PUT repos/o/r/environments/production',
      'gh api graphql -f query=x',
      'gh api repos/o/r/branches/main/protection -X DELETE',
      'gh workflow run deployer.yml -f confirmation=DEPLOYER',
      'gh secret set SUPABASE_KEY',
      'gh variable delete X',
      'gh repo edit --visibility public',
      'npm run build && gh api repos/o/r/actions/runs/2/pending_deployments',
    ])
      expect(bash(c), c).not.toBeNull();
  });
  it('déploiement : l’essai à blanc passe, le déploiement réel est réservé à un humain', () => {
    expect(bash('npm run deployer -- --essai')).toBeNull();
    for (const c of [
      'npm run deployer',
      'npm run deployer -- --oui',
      'npm run deployer -- --retour --oui',
      'npm run check && node scripts/deployer.mjs --oui',
    ])
      expect(bash(c), c).toMatch(/déploiement réservé/);
  });
  it('audit v8 : abréviations, commentaires, installations et étiquettes', () => {
    for (const c of [
      'git commit --no-veri -m x',
      'git commit --no-v -m x',
      'npm run garde-fous -- --valider "x"',
      'GARDE_FOUS_HORS_TERMINAL=1 node tools/garde-fous.mjs --valider x',
      'npm run deployer -- --oui # --essai',
      'npm run deployer -- --essai --oui',
      'npm i -D lodash',
      'npm add lodash',
      'git tag v1.0',
    ])
      expect(bash(c), c).not.toBeNull();
    for (const c of [
      'npm run deployer -- --essai',
      'git tag lot-2-debut',
      'npm install',
      'npm ci',
      'git commit -m "F01: titre"',
      'git commit -m "F02: les --no-vacances"',
    ])
      expect(bash(c), c).toBeNull();
  });
  it('audit boucle 3 : guillemets, échappements, substitutions et faux positifs', () => {
    for (const c of [
      'git commit "--no-verify" -m x',
      'git commit --no-ver"ify" -m x',
      "git commit -m x -''n",
      "node tools/garde-fous.mjs --vali''der x",
      "env GARDE_FOUS_HORS_TERMINAL''=1 node x",
      "git pu''sh",
      'git pu\\sh',
      'sh -lc "git status"',
      'bash -xc "x"',
      'git -c core.hookspath=/x commit',
      'npm  install x',
      'git commit -m "$(git push)"',
      'echo `git push`',
      'GIT PUSH',
      'node tools/deploiement.mjs',
    ])
      expect(bash(c), c).not.toBeNull();
    for (const c of [
      'git commit -m "S10 : script deployer"',
      'git add scripts/deployer.mjs',
      'rg deployer',
      'cp deploiement/github/deployer.yml .github/workflows/',
      "git tag 'lot-2-debut'",
      'node scripts/deployer.mjs --essai',
      'git diff .vscode/settings.json',
      'git restore .vscode/settings.json',
      'rg x .claude/',
    ])
      expect(bash(c), c).toBeNull();
  });
  it('audit boucle 3 : préfixes de commande, GitHub simulé, cd vers les réglages, restauration', () => {
    for (const c of [
      'env git push --force',
      'command git push',
      'time git push',
      'eval git push',
      'git -C . push',
      'git -c user.name=x push',
      'X=1 Y=2 git push',
      'GITHUB_ACTIONS=true npm run deployer -- --oui',
      'env GITHUB_ACTIONS=true npm run deployer -- --oui',
      'cd .claude && cp /tmp/x settings.json',
      'git restore --source=HEAD~3 garde-fous.lock.json',
      'git checkout -s HEAD~1 tools/',
    ])
      expect(bash(c), c).not.toBeNull();
    for (const c of ['git restore src/x.ts', 'env', 'git -C . status', 'NODE_ENV=test npx vitest run']) expect(bash(c), c).toBeNull();
  });
  it('Windows : chemins insensibles à la casse', () => {
    expect(ecrire('/projet/.GIT/hooks/pre-commit')).toMatch(/Réglages/);
    expect(ecrire('/projet/Tools/garde-fous.mjs')).toMatch(/Fichier protégé/);
  });
  it("bloque l'édition directe des garde-fous, pas celle du code", () => {
    expect(ecrire('/projet/vite.config.ts')).toMatch(/Fichier protégé/);
    expect(ecrire('/projet/tools/nouveau.mjs')).toMatch(/Fichier protégé/);
    expect(ecrire('/projet/garde-fous.lock.json')).toMatch(/Fichier protégé/);
    expect(ecrire('/projet/package.json')).toBeNull(); // champs protégés vérifiés par garde-fous.mjs
    expect(ecrire('/projet/docs/socle/RELECTURE.md')).toMatch(/Fichier protégé/);
    expect(ecrire('/projet/.github/prompts/construire-application.prompt.md')).toMatch(/Fichier protégé/);
    expect(ecrire('/projet/src/modules/clients/index.ts')).toBeNull();
    expect(ecrire('/projet/plan/GARDE-FOUS.md')).toBeNull();
  });
  it('bloque la falsification de la note du dernier contrôle complet', () => {
    expect(ecrire('/projet/node_modules/.cache/kit-socle/controle-complet.json')).toMatch(/réservé/);
    for (const c of [
      'echo {} > node_modules/.cache/kit-socle/controle-complet.json',
      "node -e \"require('fs').writeFileSync('node_modules/.cache/kit-socle/controle-complet.json','{}')\"",
    ])
      expect(bash(c), c).toMatch(/note du dernier contrôle complet/);
    expect(ecrire('/projet/node_modules/.cache/kit-socle/controle-lot.json')).toMatch(/réservé/); // v24.7
    expect(bash('cd node_modules/.cache && cp /tmp/x kit-socle/controle-lot.json')).not.toBeNull();
    expect(bash('cat node_modules/.cache/kit-socle/controle-lot.json')).toBeNull();
    expect(bash('cat node_modules/.cache/kit-socle/controle-complet.json')).toBeNull(); // lecture permise
    expect(bash('cat a.json > node_modules/.cache/kit-socle/controle-complet.json')).not.toBeNull();
    expect(bash('npm run check:tache')).toBeNull();
    expect(bash('npm run check:tache -- --complet')).toBeNull();
  });

  it('construction parallèle : mêmes règles dans un worktree (.claude/worktrees/<nom>/)', () => {
    expect(ecrire('/projet/.claude/worktrees/f04/src/modules/ventes/module.ts')).toBeNull();
    expect(ecrire('/projet/.claude/worktrees/f04/node_modules/.cache/kit-socle/controle-complet.json')).toMatch(/réservé/);
    expect(ecrire('/projet/.claude/worktrees/f04/tools/tracabilite.mjs')).toMatch(/protégé/);
    expect(ecrire('/projet/.claude/worktrees/f04/.claude/settings.json')).toMatch(/Réglages/);
    expect(ecrire('/projet/.claude/settings.json')).toMatch(/Réglages/);
    expect(ecrire('/projet/.claude/worktrees/f04/.git')).toMatch(/Réglages/); // pointeur du worktree vers le dépôt
  });
});
