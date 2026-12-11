// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  avertissements,
  coherence,
  FICHIERS_AGENTS,
  lireCatalogue,
  modeleEcrit,
  planifier,
  proposer,
  remplacerModele,
  validerCatalogue,
  valeurModele,
} from './modeles.mjs';

const catalogue = () => lireCatalogue();
const AGENT_COPILOT =
  "---\nname: Expert\ndescription: Tâches à risque.\nmodel: ['Claude Opus 5.5 (copilot)', 'Claude Opus 5 (copilot)']\n---\n\nCorps : model: ne pas toucher.\n";

describe('catalogue des modèles (config/modeles.json)', () => {
  it('est valide et couvre les cinq agents', () => {
    const c = catalogue();
    expect(Object.keys(c.roles).sort()).toEqual(Object.keys(FICHIERS_AGENTS).sort());
  });

  it('refuse un catalogue mal formé, avec un message lisible', () => {
    const c = structuredClone(catalogue());
    c.modeles['opus-5-5'].niveau = 'tres-fort';
    c.roles.expert.proposes = ['inconnu'];
    expect(() => validerCatalogue(c)).toThrow(/niveau « tres-fort »[\s\S]*proposé « inconnu »/);
  });
});

describe('choix proposés par agent', () => {
  it('recommande en premier le modèle du rôle, sans jamais Haiku ni Fable', () => {
    const c = catalogue();
    expect(proposer(c, 'cadreur').map((p) => p.id)).toEqual(['opus-5-5', 'sonnet-5-5']);
    expect(proposer(c, 'cadreur')[0].recommande).toBe(true);
    for (const agent of Object.keys(FICHIERS_AGENTS)) {
      const ids = proposer(c, agent).map((p) => p.id);
      expect(ids).not.toContain('haiku-5-5');
      expect(ids).not.toContain('fable-5-1');
    }
  });

  it('ne propose jamais Sonnet à l’Expert, au Designer ni au Relecteur', () => {
    const c = catalogue();
    for (const agent of ['expert', 'designer', 'relecteur']) expect(proposer(c, agent).map((p) => p.id)).toEqual(['opus-5-5', 'opus-5']);
  });

  it('propose un modèle ajouté à la main s’il est testé et au niveau du rôle', () => {
    const c = structuredClone(catalogue());
    c.modeles['opus-6'] = {
      nom: 'Claude Opus 6',
      copilot: 'Claude Opus 6 (copilot)',
      claude: 'claude-opus-6',
      niveau: 'eleve',
      cout: 'eleve',
      teste: true,
    };
    expect(proposer(c, 'relecteur').map((p) => p.id)).toContain('opus-6');
    c.modeles['opus-6'].teste = false;
    expect(proposer(c, 'relecteur').map((p) => p.id)).not.toContain('opus-6');
  });
});

describe('avertissements', () => {
  it('signale sous le minimum, non testé, coût très élevé et niveau inconnu', () => {
    const c = structuredClone(catalogue());
    expect(avertissements(c, 'expert', 'opus-5-5')).toEqual([]);
    expect(avertissements(c, 'expert', 'sonnet-5-5').join()).toMatch(/sous le niveau minimum/);
    expect(avertissements(c, 'cadreur', 'haiku-5-5').join()).toMatch(/sous le niveau minimum.*pas été testé/);
    expect(avertissements(c, 'relecteur', 'fable-5-1').join()).toMatch(/pas été testé.*coût très élevé/);
    c.modeles['gpt-x'] = { nom: 'GPT X', copilot: 'GPT X', claude: null, niveau: 'inconnu', teste: false };
    expect(avertissements(c, 'constructeur', 'gpt-x').join()).toMatch(/Niveau de « GPT X » inconnu.*pas été testé/);
  });
});

describe('écriture des fichiers d’agents', () => {
  it('remplace seulement le champ model de l’en-tête', () => {
    const texte = remplacerModele(AGENT_COPILOT, "['Claude Sonnet 5.5 (copilot)']");
    expect(modeleEcrit(texte)).toBe("['Claude Sonnet 5.5 (copilot)']");
    expect(texte).toContain('Corps : model: ne pas toucher.');
    expect(texte.replace(/^model:.*$/m, '')).toBe(AGENT_COPILOT.replace(/^model:.*$/m, ''));
    expect(() => remplacerModele('sans en-tête', 'opus')).toThrow(/en-tête/);
  });

  it('garde le modèle de secours dans Copilot', () => {
    const c = catalogue();
    expect(valeurModele(c, 'opus-5-5', 'copilot')).toBe("['Claude Opus 5.5 (copilot)', 'Claude Opus 5 (copilot)']");
    expect(valeurModele(c, 'sonnet-5-5', 'claude')).toBe('sonnet');
  });

  it('bloque un choix à risque sans confirmation, l’accepte avec', () => {
    const c = catalogue();
    const lire = () => AGENT_COPILOT;
    expect(planifier(c, { relecteur: 'sonnet-5-5' }, { lire }).bloquants.join()).toMatch(/relecteur : .*sous le niveau minimum/);
    const r = planifier(c, { relecteur: 'sonnet-5-5' }, { lire, confirmer: true });
    expect(r.bloquants).toEqual([]);
    expect(r.selection.relecteur).toBe('sonnet-5-5');
    expect(modeleEcrit(r.fichiers.get('.github/agents/relecteur.agent.md'))).toBe(
      "['Claude Sonnet 5.5 (copilot)', 'Claude Sonnet 5 (copilot)']",
    );
    expect(modeleEcrit(r.fichiers.get('.claude/commands/relire-lot.md'))).toBe('sonnet');
  });

  it('garde le modèle recommandé pour l’outil où le modèle choisi n’existe pas', () => {
    const c = structuredClone(catalogue());
    c.modeles['gpt-x'] = { nom: 'GPT X', copilot: 'GPT X', claude: null, niveau: 'eleve', teste: false };
    const r = planifier(c, { constructeur: 'gpt-x' }, { lire: () => AGENT_COPILOT, confirmer: true });
    expect(modeleEcrit(r.fichiers.get('.github/agents/constructeur.agent.md'))).toBe("['GPT X']");
    expect(modeleEcrit(r.fichiers.get('.claude/agents/constructeur.md'))).toBe('sonnet');
    expect(r.notes.join()).toMatch(/n'existe pas pour claude/);
  });

  it('refuse un agent ou un modèle inconnu', () => {
    const c = catalogue();
    expect(() => planifier(c, { stagiaire: 'opus-5-5' }, { lire: () => AGENT_COPILOT })).toThrow(/Agent inconnu/);
    expect(() => planifier(c, { expert: 'gpt-99' }, { lire: () => AGENT_COPILOT })).toThrow(/absent de config\/modeles.json/);
  });
});

describe('fichiers d’agents livrés', () => {
  it('suivent la sélection du catalogue', () => {
    expect(coherence(catalogue(), (f) => readFileSync(f, 'utf8'))).toEqual([]);
  });
});
