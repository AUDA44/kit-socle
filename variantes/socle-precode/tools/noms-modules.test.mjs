// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nomPris } from './noms-modules.mjs';

describe('nouveau-module · noms réservés', () => {
  it('refuse les noms du socle et les collections déjà déclarées, accepte les autres', () => {
    const racine = mkdtempSync(join(tmpdir(), 'noms-'));
    try {
      mkdirSync(join(racine, 'core'), { recursive: true });
      writeFileSync(join(racine, 'core', 'schema.ts'), "definirCollection({ nom: 'personnes', fichier: 'personnes.json' });\n");
      for (const id of ['projet', 'users', 'vue', 'personne', 'personnes']) expect(nomPris(id, racine), id).not.toBeNull();
      for (const id of ['contrats', 'clients']) expect(nomPris(id, racine), id).toBeNull();
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });
});
