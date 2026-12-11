// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { skillsAttendus, titresDeTests, verifierTracabilite } from './tracabilite.mjs';

let racine;
const ecrire = (chemin, contenu) => {
  const complet = join(racine, chemin);
  mkdirSync(dirname(complet), { recursive: true });
  writeFileSync(complet, contenu);
};

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'tracabilite-'));
});
afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

/** Projet cadré minimal et cohérent. */
function projetValide(coche = true) {
  ecrire('docs/BUSINESS_RULES.md', '# Règles\n## Clients\n### R-CLI-01 · Remise\n- **Règle** : x\n');
  ecrire('docs/SPEC.md', '# Spéc\n## 4. Modules\n| Module | Rôle |\n|---|---|\n| clients | Gérer |\n\n## 5. Détail\n');
  ecrire('plan/tasks/F01-clients.md', '# F01 clients\n**Exécutant** : Constructeur\nModule clients, règle R-CLI-01.\n');
  ecrire('plan/socle/S01-coquille.md', '# S01\n');
  ecrire(
    'plan/PROGRESS.md',
    `- [x] Cadrage\n- [x] **S01** · Coquille → \`plan/socle/S01-coquille.md\`\n- [${coche ? 'x' : ' '}] **F01** · Clients → \`plan/tasks/F01-clients.md\`\n`,
  );
  ecrire('src/modules/clients/domain/remise.test.ts', "it('R-CLI-01 remise', () => {});\n");
  ecrire('plan/JOURNAL.md', '| 2026-11-20 | F01 | fin | Skills : regles-metier | 1 h |\n');
}

describe('verifierTracabilite', () => {
  it('est non applicable sans BUSINESS_RULES.md', () => {
    const res = verifierTracabilite(racine);
    expect(res.applicable).toBe(false);
    expect(res.erreurs).toEqual([]);
  });

  it('accepte un projet cohérent', () => {
    projetValide();
    const res = verifierTracabilite(racine);
    expect(res.applicable).toBe(true);
    expect(res.erreurs).toEqual([]);
    expect(res.avertissements).toEqual([]);
  });

  it('exige le test quand la tâche est cochée', () => {
    projetValide();
    rmSync(join(racine, 'src'), { recursive: true });
    const res = verifierTracabilite(racine);
    expect(res.erreurs.join('\n')).toContain('R-CLI-01');
  });

  it("n'avertit que si la tâche n'est pas cochée", () => {
    projetValide(false);
    rmSync(join(racine, 'src'), { recursive: true });
    const res = verifierTracabilite(racine);
    expect(res.erreurs).toEqual([]);
    expect(res.avertissements.join('\n')).toContain('R-CLI-01');
  });

  it('signale un fichier de tâche absent de PROGRESS.md', () => {
    projetValide();
    ecrire('plan/tasks/F02-factures.md', '# F02\n');
    const res = verifierTracabilite(racine);
    expect(res.erreurs.join('\n')).toContain('plan/tasks/F02-factures.md');
  });

  it('signale un renvoi de PROGRESS.md vers un fichier inexistant, en ignorant les lignes de gabarit', () => {
    projetValide();
    ecrire(
      'plan/PROGRESS.md',
      '- [x] **S01** · Coquille → `plan/socle/S01-coquille.md`\n- [x] **F01** · Clients → `plan/tasks/F01-clients.md`\n- [ ] **F09** · Fantôme → `plan/tasks/F09-fantome.md`\n- [ ] **S03** · <titre> → `plan/socle/S03-*.md`\n',
    );
    const res = verifierTracabilite(racine);
    expect(res.erreurs).toEqual(['PROGRESS.md pointe vers plan/tasks/F09-fantome.md, fichier inexistant.']);
  });

  it('exige l’exécutant de chaque tâche (Constructeur ou Expert)', () => {
    projetValide();
    ecrire('plan/tasks/F01-clients.md', '# F01 clients\nModule clients, règle R-CLI-01.\n');
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('champ « **Exécutant** : Constructeur | Expert » absent');
    ecrire('plan/tasks/F01-clients.md', '# F01 clients\n**Exécutant** : Opus · **Raison** : x\nModule clients, règle R-CLI-01.\n');
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('exécutant « Opus » inconnu');
    ecrire('plan/tasks/F01-clients.md', '# F01 clients\n**Exécutant** : Expert · **Raison** : droits\nModule clients, règle R-CLI-01.\n');
    expect(verifierTracabilite(racine).erreurs.filter((e) => e.includes('xécutant'))).toEqual([]);
    for (const ligne of [
      '**Exécutant :** Expert',
      'Exécutant : expert',
      'Executant : Constructeur',
      'Exe\u0301cutant : Expert'.normalize('NFD'),
    ]) {
      ecrire('plan/tasks/F01-clients.md', `# F01 clients\n${ligne}\nModule clients, règle R-CLI-01.\n`);
      expect(
        verifierTracabilite(racine).erreurs.filter((e) => e.includes('xécutant')),
        ligne,
      ).toEqual([]);
    }
    ecrire('plan/tasks/F01-clients.md', '# F01 clients\n**Exécutant** : Constructeur-bis\nModule clients, règle R-CLI-01.\n');
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('exécutant « Constructeur-bis » inconnu');
  });

  it('signale un module de la spécification cité dans aucune tâche', () => {
    projetValide();
    ecrire('docs/SPEC.md', '## 4. Modules\n| Module | Rôle |\n|---|---|\n| clients | a |\n| factures | b |\n');
    const res = verifierTracabilite(racine);
    expect(res.erreurs.join('\n')).toContain('factures');
    expect(res.erreurs.join('\n')).not.toContain('« clients »');
  });
  it('signale un champ de gabarit oublié, en ignorant le code et les balises HTML', () => {
    projetValide();
    ecrire('docs/DATA_MODEL.md', '# Modèle\n\n```ts\ntype Liste = Array<string>;\n```\n\nType `Map<string, number>`.<br>\n');
    ecrire('docs/DECISIONS.md', '| D01 | Socle | Variante <V1 · Local / V2> |\n');
    const champs = verifierTracabilite(racine).erreurs.filter((e) => e.includes('champ de gabarit'));
    expect(champs).toHaveLength(1);
    expect(champs[0]).toContain('docs/DECISIONS.md:1');
  });
});

describe('traçabilité stricte : seuls les titres de tests comptent', () => {
  it('refuse un identifiant présent seulement dans un commentaire ou dans le corps du test', () => {
    projetValide();
    ecrire(
      'src/modules/clients/domain/remise.test.ts',
      "// R-CLI-01 à tester\nit('remise', () => { /* R-CLI-01 */ const x = 'R-CLI-01'; });\n",
    );
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('R-CLI-01');
  });

  it('refuse un test skip', () => {
    projetValide();
    ecrire('src/modules/clients/domain/remise.test.ts', "it.skip('R-CLI-01 remise', () => {});\ntest.todo('R-CLI-01 bis');\n");
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('R-CLI-01');
  });

  it('accepte test, describe et it.each, quel que soit le guillemet', () => {
    expect(titresDeTests('test("R-A-01 a", () => {}); describe(`R-B-02 b`, () => {}); it.each([1, 2])("R-C-03 %i", () => {});')).toEqual([
      'R-A-01 a',
      'R-B-02 b',
      'R-C-03 %i',
    ]);
    projetValide();
    ecrire('src/modules/clients/domain/remise.test.ts', 'describe(`R-CLI-01 remise`, () => { it("ok", () => {}); });\n');
    expect(verifierTracabilite(racine).erreurs).toEqual([]);
  });
});

describe('relecture et journal imposés', () => {
  const progress = (lot0, lot1) =>
    `## Lot 0 · Socle\n- [${lot0}] **S01** · Coquille → \`plan/socle/S01-coquille.md\`\n\n## Lot 1 · Clients\n- [${lot1}] **F01** · Clients → \`plan/tasks/F01-clients.md\`\n- [ ] **F02** · Factures\n`;
  const journal = '| 2026-01-01 | S01 | fin | ok | 5 min |\n| 2026-01-02 | F01 | fin | Skills : regles-metier | 5 min |\n';

  it('exige une relecture acceptée quand le lot suivant a avancé', () => {
    projetValide();
    ecrire('plan/PROGRESS.md', progress('x', 'x'));
    ecrire('plan/JOURNAL.md', journal);
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('Lot 0 terminé mais relecture absente ou non acceptée');
    ecrire('plan/relectures/lot-0.md', 'Verdict : lot refusé\n');
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('Lot 0 terminé mais relecture');
    ecrire('plan/relectures/lot-0.md', 'Verdict : lot accepté / lot à corriger (N bloquants, M majeurs)\n');
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('relecture absente ou non acceptée');
    ecrire('plan/relectures/lot-0.md', '# Relecture\n**Verdict : Lot accepté**\n');
    expect(verifierTracabilite(racine).erreurs).toEqual([]);
  });

  it("n'exige rien tant que le lot suivant n'a pas commencé", () => {
    projetValide();
    ecrire('plan/PROGRESS.md', progress('x', ' '));
    ecrire('plan/JOURNAL.md', journal);
    expect(verifierTracabilite(racine).erreurs).toEqual([]);
  });

  it('exige que chaque tâche cochée soit citée dans le journal, y compris -corr', () => {
    projetValide();
    ecrire('plan/PROGRESS.md', `## Lot 1 · Clients\n- [x] **F01** · a\n- [x] **F01-corr** · b\n- [x] **S01** · c\n- [ ] **F02** · d\n`);
    ecrire('plan/JOURNAL.md', '| 2026-01-02 | F01-corr | fin | ok | 5 min |\n| 2026-01-03 | S01 | fin | ok | 1 min |\n');
    const erreurs = verifierTracabilite(racine).erreurs.join('\n');
    expect(erreurs).toContain('Tâche F01 cochée mais jamais citée');
    expect(erreurs).not.toContain('F01-corr cochée');
    ecrire('plan/JOURNAL.md', '| F01 | F01-corr | S01 |\n| F01 | fin | Skills : regles-metier |\n');
    expect(verifierTracabilite(racine).erreurs).toEqual([]);
  });
  it('exige la ligne « Skills : » des tâches cochées et les skills attendus (règle, écran, Excel, Expert droits)', () => {
    projetValide();
    ecrire(
      'plan/tasks/F01-clients.md',
      '# F01 clients\n**Exécutant** : Expert · **Raison** : droits par projet\nModule clients, règle R-CLI-01.\n- `ui/` : liste et fiche client\n- docs/EXCEL.md §Clients\n',
    );
    ecrire('plan/JOURNAL.md', '| 2026-11-20 | F01 | fin | ok | 1 h |\n');
    expect(verifierTracabilite(racine).erreurs.join('\n')).toContain('Tâche F01 cochée sans ligne « Skills : … »');
    ecrire('plan/JOURNAL.md', '| 2026-11-20 | F01 | fin | Skills : regles-metier | 1 h |\n');
    const erreurs = verifierTracabilite(racine).erreurs.join('\n');
    for (const s of ['interface-socle', 'import-excel', 'relecture-securite']) expect(erreurs).toContain(`skill « ${s} » attendu`);
    expect(erreurs).not.toContain('« regles-metier » attendu');
    ecrire(
      'plan/JOURNAL.md',
      '| 2026-11-20 | F01 | fin | Skills : regles-metier, interface-socle, import-excel, relecture-securite, conformite | 1 h |\n',
    );
    expect(verifierTracabilite(racine).erreurs.filter((e) => /[Ss]kill/.test(e))).toEqual([]);
    // Gabarit non rempli : rien d'attendu.
    expect(skillsAttendus('- `ui/` : <vues>\n- docs/EXCEL.md §<onglet>\nR-<MOD>-01\n**Exécutant** : <Constructeur | Expert>')).toEqual([]);
  });

  it('profil Essentiel : pas de relecture par lot, mais relecture finale exigée quand Z01 est cochée', () => {
    projetValide();
    ecrire('package.json', JSON.stringify({ profil: 'essentiel' }));
    ecrire(
      'plan/PROGRESS.md',
      '## Lot 0 · Socle\n- [x] **S01** · Coquille → `plan/socle/S01-coquille.md`\n\n## Lot 1 · Clients\n- [x] **F01** · Clients → `plan/tasks/F01-clients.md`\n\n## Lot final · Finitions\n- [x] **Z01** · Finitions\n',
    );
    ecrire('plan/JOURNAL.md', '| S01 | F01 | Z01 |\n| F01 | fin | Skills : regles-metier |\n');
    const erreurs = verifierTracabilite(racine).erreurs.join('\n');
    expect(erreurs).not.toContain('Lot 0 terminé');
    expect(erreurs).toContain('relecture finale absente');
    ecrire('plan/relectures/lot-final.md', 'Verdict : lot accepté\n');
    expect(verifierTracabilite(racine).erreurs).toEqual([]);
  });

  it('signale une tâche du socle absente du guide ou du gabarit du plan', () => {
    ecrire('plan/socle/S05-x.md', '# S05\n');
    ecrire('plan/socle/S14-y.md', '# S14\n');
    ecrire('docs/templates/PROGRESS.template.md', '- [ ] **S05** · x\n');
    ecrire('docs/GUIDE.md', '| 0 · Socle | S01–S12 |\n');
    const erreurs = verifierTracabilite(racine).erreurs.join('\n');
    expect(erreurs).toContain('S14 absente de docs/templates/PROGRESS.template.md');
    expect(erreurs).toContain("S14 n'est pas décrite dans docs/GUIDE.md");
    expect(erreurs).not.toContain('S05');
  });
});

describe('lots de plan/PROGRESS.md', () => {
  it('identifiants des lots numérotés et nommés (étiquette lot-<identifiant>-debut)', async () => {
    const { lotsDeProgress } = await import('./tracabilite.mjs');
    const lots = lotsDeProgress(
      [
        '## Lot 0 · Socle',
        '- [x] **S01** a',
        '## Lot finition visuelle · Thèmes',
        '- [ ] **S13** b',
        '## Lot final · Finitions',
        '- [ ] **Z01** c',
      ].join('\n'),
    );
    expect(lots.map((l) => l.numero)).toEqual(['0', 'finition-visuelle', 'final']);
    expect(lots[1]?.taches).toEqual([{ id: 'S13', cochee: false }]);
  });
});
