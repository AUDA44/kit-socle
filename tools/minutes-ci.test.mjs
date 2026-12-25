// Minutes GitHub Actions des applications (v24.5) : aucun contrôle retiré, seulement les passages inutiles évités.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const racine = join(import.meta.dirname, '..');
const lire = (f) => readFileSync(join(racine, f), 'utf8');

describe('minutes de la CI (v24.5)', () => {
  it('demande garde-fous/… : seul le contrôle des garde-fous tourne ; autres demandes, main et lancement manuel, check:lot', () => {
    const yml = lire('.github/workflows/qualite.yml');
    // Le nom de la branche ne suffit pas : seuls la référence et la liste des demandes peuvent changer.
    expect(yml).toContain('[[ "$GITHUB_HEAD_REF" == garde-fous/* ]]');
    expect(yml).toContain("grep -qvxE 'garde-fous\\.lock\\.json|plan/GARDE-FOUS\\.md'");
    expect(yml).not.toMatch(/SEULEMENT_GARDE_FOUS: /);
    expect(yml).toMatch(/- run: node tools\/garde-fous\.mjs --strict\n/); // toujours, sans condition
    expect(yml).toMatch(
      /- name: Contrôle complet\n\s+run: npm run check:lot\n\s+if: env\.SEULEMENT_GARDE_FOUS != 'true' && steps\.deja\.outputs\.deja != 'oui'/,
    );
    expect(yml).toMatch(/push:\n\s+branches: \[main\]\n\s+pull_request:\n\s+workflow_dispatch:/);
  });
  it('même code déjà vert (v24.7) : garde-fous d’abord, sans condition, puis la question, puis le contrôle', () => {
    const yml = lire('.github/workflows/qualite.yml');
    const rang = (t) => yml.indexOf(t);
    expect(rang('node tools/garde-fous.mjs --strict')).toBeLessThan(rang('node tools/ci-deja-vert.mjs'));
    expect(rang('node tools/ci-deja-vert.mjs')).toBeLessThan(rang('- name: Contrôle complet'));
    expect(yml).toMatch(/actions: read/);
    expect(yml).not.toMatch(/: write/);
  });
  it('Dependabot : mensuel, groupé, peu de demandes ouvertes', () => {
    const yml = lire('.github/dependabot.yml');
    expect(yml.match(/interval: monthly/g)).toHaveLength(2);
    expect(yml).not.toMatch(/weekly/);
    expect(yml).toMatch(/dependances-mineures:/);
    expect(yml).toMatch(/dependances-majeures:/);
    expect(yml).toMatch(/actions-github:/);
  });
  it('skill tests-et-preuves : comprendre l’échec de la CI avant de renvoyer', () => {
    const skill = lire('.github/skills/tests-et-preuves/SKILL.md');
    expect(skill).toMatch(/## 7\. Échec de la CI/);
    expect(skill).toMatch(/gh run view <id> --log-failed/);
  });
});
