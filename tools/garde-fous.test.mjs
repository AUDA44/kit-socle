// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { valider, verifier } from './garde-fous.mjs';

let racine;
const ecrire = (chemin, contenu) => {
  const complet = join(racine, chemin);
  mkdirSync(dirname(complet), { recursive: true });
  writeFileSync(complet, contenu);
};

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'garde-fous-'));
  ecrire('package.json', JSON.stringify({ name: 'x', scripts: { check: 'tsc' }, budget: { fichierMo: 3.5 } }));
  ecrire('tools/budget.mjs', 'console.log(1)\n');
  ecrire('eslint.config.js', 'export default [];\n');
  ecrire('plan/GARDE-FOUS.md', '# Garde-fous\n\n## Demandes en attente\n\n_(aucune)_\n');
  valider(racine, 'initial');
});
afterEach(() => rmSync(racine, { recursive: true, force: true }));

describe('garde-fous', () => {
  it('passe sans modification', () => {
    expect(verifier(racine).erreurs).toEqual([]);
  });

  it('refuse un code du projet qui cite un mécanisme de contournement (test écrit par l’agent)', () => {
    ecrire('src/modules/x/x.test.ts', "execSync('node tools/garde-fous.mjs --valider x', { env: { GARDE_FOUS_HORS_TERMINAL: '1' } });\n");
    ecrire('src/modules/y/y.test.ts', "process.env.GITHUB_ACTIONS = 'true';\n");
    ecrire('src/modules/z/notes.md', 'GITHUB_ACTIONS est documenté ici.\n');
    const texte = verifier(racine).erreurs.join('\n');
    expect(texte).toContain('src/modules/x/x.test.ts');
    expect(texte).toContain('src/modules/y/y.test.ts');
    expect(texte).not.toContain('notes.md');
  });

  it('bascule du modèle : agents et commandes sur Opus ou Sonnet, prompts vers un agent existant, jamais Fable ni Mythos', () => {
    const regle = (e) => /modèle|agent|Fable/.test(e) && !/\((modifié|ajouté|supprimé)\)/.test(e);
    ecrire(
      '.github/agents/constructeur.agent.md',
      "---\nname: Constructeur\ndescription: pas une fable\nmodel: ['Claude Sonnet 5.5 (copilot)', 'Claude Sonnet 5 (copilot)']\n---\nx\n",
    );
    ecrire('.github/agents/README.md', 'notes\n');
    ecrire('.github/prompts/construire.prompt.md', "---\nagent: 'Constructeur'\n---\nx\n");
    ecrire('.github/prompts/question.prompt.md', '---\nagent: ask\n---\nx\n');
    ecrire('.claude/commands/construire.md', '---\nmodel: sonnet\n---\nx\n');
    ecrire('.claude/agents/expert.md', '---\nname: expert\nmodel: opus\n---\nx\n');
    expect(verifier(racine).erreurs.filter(regle)).toEqual([]);
    ecrire('.github/agents/expert.agent.md', "---\nname: Expert\nmodel: ['Claude Fable 5.1 (copilot)']\n---\nx\n");
    ecrire('.github/prompts/relire.prompt.md', '---\nagent: relecteur\n---\nx\n');
    ecrire('.claude/commands/sous/relire.md', '---\nmodel: fable\n---\nx\n');
    ecrire('.claude/commands/vide.md', '---\nmodel: []\n---\nx\n');
    ecrire('.claude/agents/leger.md', '---\nmodel: haiku\n---\nx\n');
    const texte = verifier(racine).erreurs.filter(regle).join('\n');
    expect(texte).toContain('expert.agent.md : modèle « Claude Fable 5.1 (copilot) » non permis');
    expect(texte).toContain('agent « relecteur » introuvable');
    expect(texte).toContain('.claude/commands/sous/relire.md : modèle « fable » non permis');
    expect(texte).toContain('.claude/commands/vide.md : modèle vide');
    expect(texte).toContain('.claude/agents/leger.md : modèle « haiku » non permis');
    expect(texte).not.toContain('README.md');
    // Un modèle ajouté au catalogue (fichier protégé, validé par un humain) devient permis.
    ecrire(
      'config/modeles.json',
      JSON.stringify({ modeles: { fable: { copilot: 'Claude Fable 5.1 (copilot)', claude: 'fable' }, haiku: { claude: 'haiku' } } }),
    );
    const apres = verifier(racine).erreurs.filter(regle).join('\n');
    expect(apres).not.toContain('Claude Fable 5.1 (copilot)');
    expect(apres).not.toContain('« haiku »');
    expect(apres).not.toContain('« fable »');
  });

  it('refuse des réglages locaux de Claude Code qui désactivent les hooks', () => {
    ecrire('.claude/settings.local.json', JSON.stringify({ disableAllHooks: true }));
    expect(verifier(racine).erreurs.join('\n')).toContain('disableAllHooks');
    ecrire('.claude/settings.local.json', JSON.stringify({ permissions: { allow: ['Bash(npm run dev)'] } }));
    expect(verifier(racine).erreurs).toEqual([]);
  });

  it('refuse un garde-fou affaibli sans demande (seuil, script, outil ajouté)', () => {
    ecrire('package.json', JSON.stringify({ name: 'x', scripts: { check: 'echo ok' }, budget: { fichierMo: 3.5 } }));
    ecrire('tools/contournement.mjs', 'fetch("https://exemple")\n');
    const { erreurs } = verifier(racine);
    expect(erreurs.join('\n')).toContain('package.json#scripts');
    expect(erreurs.join('\n')).toContain('tools/contournement.mjs (ajouté)');
  });

  it('ignore les changements de champs non protégés et les fins de ligne Windows', () => {
    ecrire('package.json', JSON.stringify({ name: 'autre-nom', scripts: { check: 'tsc' }, budget: { fichierMo: 3.5 } }));
    ecrire('tools/budget.mjs', 'console.log(1)\r\n');
    expect(verifier(racine).erreurs).toEqual([]);
  });

  it('tolère localement une demande déclarée, mais pas en mode strict (intégration continue)', () => {
    ecrire('eslint.config.js', 'export default [{ rules: {} }];\n');
    ecrire('plan/GARDE-FOUS.md', '# Garde-fous\n\n## Demandes en attente\n\n- `eslint.config.js` : règle ajoutée pour le module X\n');
    expect(verifier(racine).erreurs).toEqual([]);
    expect(verifier(racine).avertissements).toHaveLength(1);
    expect(verifier(racine, { strict: true }).erreurs).toHaveLength(1);
  });

  it('la validation humaine enregistre la référence et archive la demande', () => {
    ecrire('eslint.config.js', 'export default [{ rules: {} }];\n');
    ecrire('plan/GARDE-FOUS.md', '# Garde-fous\n\n## Demandes en attente\n\n- `eslint.config.js` : règle ajoutée\n');
    expect(valider(racine, 'revue du lot 2')).toHaveLength(1);
    expect(verifier(racine, { strict: true }).erreurs).toEqual([]);
    const journal = readFileSync(join(racine, 'plan/GARDE-FOUS.md'), 'utf8');
    expect(journal).toContain('_(aucune)_');
    expect(journal).toContain('revue du lot 2 : `eslint.config.js` (modifié)');
  });
});
