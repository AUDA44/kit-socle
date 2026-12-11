// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ouvrirBase } from './base';
import { Fichiers } from './fichiers';
import { importerDossier } from './importer';

describe('reprise d’un dossier V1', () => {
  it('copie les fichiers (sauf le HTML) avec leurs chemins, refuse une base remplie sauf --remplacer', () => {
    const d = mkdtempSync(join(tmpdir(), 'v1-'));
    mkdirSync(join(d, '_admin'));
    mkdirSync(join(d, 'projets', 'ALPHA'), { recursive: true });
    writeFileSync(join(d, 'projets.json'), '{"records":[]}');
    writeFileSync(join(d, '_admin', 'users.json'), '{"records":[]}');
    writeFileSync(join(d, 'projets', 'ALPHA', 'projet.json'), '{}');
    writeFileSync(join(d, 'Application.html'), '<html>');
    const db = ouvrirBase(':memory:');
    expect(importerDossier(db, d)).toBe(3);
    const f = new Fichiers(db);
    expect(f.lister('').map((e) => e.name)).toEqual(['_admin', 'projets', 'projets.json']);
    expect(f.lire('projets/ALPHA/projet.json')?.contenu.toString()).toBe('{}');
    expect(() => importerDossier(db, d)).toThrow(/--remplacer/);
    expect(importerDossier(db, d, { remplacer: true })).toBe(3);
    // Journal des comptes V1 : empreintes retirées à la reprise (lisible par toute session en V2).
    mkdirSync(join(d, '_admin', '_journal'));
    writeFileSync(
      join(d, '_admin', '_journal', '2026-10.ndjson'),
      '{"user":"a","apres":{"login":"a","hash":"h","sel":"s","iterations":1}}\n',
    );
    expect(importerDossier(db, d, { remplacer: true })).toBe(4);
    expect(f.lire('_admin/_journal/2026-10.ndjson')?.contenu.toString()).not.toMatch(/"(hash|sel|iterations)"/);
  });
});
