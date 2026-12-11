// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { migrer } from './v23.mjs';

describe('adaptation v23', () => {
  let racine;
  afterEach(() => racine && rmSync(racine, { recursive: true, force: true }));

  it('crée plan/LECONS.md depuis le modèle, sans jamais écraser celui de l’application', async () => {
    racine = mkdtempSync(join(tmpdir(), 'v23-'));
    mkdirSync(join(racine, 'plan'));
    const journal = [];
    await migrer({ racine, journal: (m) => journal.push(m) });
    expect(readFileSync(join(racine, 'plan/LECONS.md'), 'utf8')).toContain('## diagnostic');
    expect(journal).toHaveLength(1);
    writeFileSync(join(racine, 'plan/LECONS.md'), '# Leçons\n\n## diagnostic\n\n- 2026-12-10 · règle · contexte\n');
    await migrer({ racine, journal: (m) => journal.push(m) });
    expect(readFileSync(join(racine, 'plan/LECONS.md'), 'utf8')).toContain('règle · contexte');
    expect(journal).toHaveLength(1);
  });
});
