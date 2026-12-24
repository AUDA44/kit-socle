// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decision } from './garde-claude.mjs';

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
