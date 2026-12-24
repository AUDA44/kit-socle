// La règle « quel contrôle, à quel moment » (docs/socle/TESTS.md, v24.7) et ce que font les outils doivent rester d'accord,
// et chaque agent doit y être renvoyé : une consigne oubliée relance des contrôles pour rien ou en saute un.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DUREE_NOTE_MS } from './controle-lot.mjs';
import { CADENCE, decider, SEUIL_FICHIERS } from './verification-tache.mjs';

const lire = (f) => readFileSync(join(import.meta.dirname, '..', f), 'utf8');
const regle = lire('docs/socle/TESTS.md');

describe('règle des contrôles', () => {
  it('chaque commande citée existe', () => {
    const scripts = JSON.parse(lire('package.json')).scripts;
    // « deployer » arrive avec la variante choisie au cadrage.
    for (const [, nom] of regle.matchAll(/`npm run ([\w:-]+)/g)) if (nom !== 'deployer') expect(scripts, nom).toHaveProperty([nom]);
  });
  it('les seuils écrits sont ceux des outils', () => {
    expect(regle).toContain(`plus de ${SEUIL_FICHIERS} fichiers`);
    expect(regle).toContain(`${CADENCE} commits`);
    expect(regle).toContain(`dans les ${DUREE_NOTE_MS / 3_600_000} h`);
  });
  it('le tri annoncé est celui de l’outil', () => {
    const complet = (f) => decider({ fichiers: [f], commitsDepuisComplet: 0 }).complet;
    expect(complet('tests/e2e/clients.spec.ts')).toBe(false);
    for (const f of ['src/modules/clients/domain/droits.ts', 'src/core/storage/depot.ts', 'tools/csp.mjs', 'package.json'])
      expect(complet(f), f).toBe(true);
  });
  it('tous les agents y sont renvoyés', () => {
    for (const f of [
      'AGENTS.md',
      '.github/copilot-instructions.md',
      '.github/skills/tests-et-preuves/SKILL.md',
      '.github/agents/constructeur.agent.md',
      '.github/agents/designer.agent.md',
      '.github/agents/expert.agent.md',
      '.github/agents/relecteur.agent.md',
      '.claude/commands/construire-application.md',
      '.claude/commands/relire-lot.md',
      '.claude/commands/ajouter-fonctionnalite.md',
      '.claude/agents/expert.md',
      '.claude/agents/constructeur-parallele.md',
      '.github/prompts/ajouter-fonctionnalite.prompt.md',
      'docs/socle/DEFINITION_OF_DONE.md',
      'docs/socle/RELECTURE.md',
    ])
      expect(lire(f), f).toContain('docs/socle/TESTS.md');
  });
});
