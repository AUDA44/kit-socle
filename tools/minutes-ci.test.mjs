// Minutes GitHub Actions des applications (v24.5) : aucun contrôle retiré, seulement les passages inutiles évités.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const racine = join(import.meta.dirname, '..');
const lire = (f) => readFileSync(join(racine, f), 'utf8');

describe('minutes de la CI (v24.5)', () => {
  it('demande garde-fous/… : seul le contrôle des garde-fous tourne ; partout ailleurs, check:lot', () => {
    const yml = lire('.github/workflows/qualite.yml');
    expect(yml).toMatch(
      /SEULEMENT_GARDE_FOUS: \$\{\{ github\.event_name == 'pull_request' && startsWith\(github\.head_ref, 'garde-fous\/'\) \}\}/,
    );
    expect(yml).toMatch(/- run: node tools\/garde-fous\.mjs --strict\n/); // toujours, sans condition
    expect(yml).toMatch(/- run: npm run check:lot\n\s+if: env\.SEULEMENT_GARDE_FOUS != 'true'/);
    expect(yml).toMatch(/push:\n\s+branches-ignore: \['dependabot\/\*\*'\]\n\s+pull_request:/);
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
