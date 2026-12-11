import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ajouterRoleQualite, migrer, repriseRgaa } from './v21.mjs';

const KIT = `export const ROLES_APPLICATION = [
  { code: 'admin', libelle: 'Administrateur' },
  { code: 'contributeur', libelle: 'Contributeur' },
  { code: 'lecteur', libelle: 'Lecteur', sansDroitDeResponsable: true },
] as const satisfies readonly DefinitionRole[];
`;

describe('migration v21 : rôle Qualité', () => {
  it('ajoute le rôle avant « lecteur »', () => {
    const r = ajouterRoleQualite(KIT);
    expect(r).toContain("{ code: 'qualite', libelle: 'Qualité', sansDroitDeResponsable: true },\n  { code: 'lecteur'");
  });
  it('sans « lecteur » : en fin de liste', () => {
    const t = KIT.replace("  { code: 'lecteur', libelle: 'Lecteur', sansDroitDeResponsable: true },\n", '');
    const r = ajouterRoleQualite(t);
    expect(r).toMatch(/code: 'contributeur', libelle: 'Contributeur' },\n.*\n\s*\{ code: 'qualite'/);
    expect(r).toContain('] as const');
  });
  it('ne fait rien si le rôle existe déjà ou si la forme est inattendue', () => {
    expect(ajouterRoleQualite(ajouterRoleQualite(KIT))).toBeNull();
    expect(ajouterRoleQualite('export const AUTRE = 1;')).toBeNull();
  });
  it('écrit le fichier et le note dans le journal', async () => {
    const racine = mkdtempSync(join(tmpdir(), 'v21-'));
    try {
      mkdirSync(join(racine, 'src'));
      writeFileSync(join(racine, 'src', 'parametres.ts'), KIT);
      const notes = [];
      await migrer({ racine, journal: (n) => notes.push(n) });
      expect(readFileSync(join(racine, 'src', 'parametres.ts'), 'utf8')).toContain("code: 'qualite'");
      expect(notes[0]).toMatch(/rôle « Qualité » ajouté/);
      await migrer({ racine, journal: (n) => notes.push(n) });
      expect(notes[1]).toMatch(/existait déjà/);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });

  it('reprend les statuts de RGAA-AUDIT.json dans VALIDATIONS.json, sans écraser un fichier existant', async () => {
    const audit = {
      version: 1,
      auditeur: 'à confirmer',
      date: null,
      criteres: {
        1.1: { statut: 'conforme', commentaire: '' },
        1.2: { statut: 'non-applicable', commentaire: '' },
        1.3: { statut: 'non-conforme', commentaire: 'Images sans alternative' },
        1.4: { statut: 'a-tester', commentaire: '' },
      },
    };
    const f = repriseRgaa(audit, '2026-12-03');
    expect(f.enregistrements).toHaveLength(4);
    expect(f.enregistrements[1]).toMatchObject({
      critere: 'rgaa-1.1',
      reponse: 'oui',
      preuve: '',
      par: 'reprise v21',
    });
    expect(f.enregistrements[2].justification).toBe('');
    expect(f.enregistrements[3]).toMatchObject({ reponse: 'non', justification: 'Images sans alternative' });
    expect(repriseRgaa({ criteres: { 1.1: { statut: 'a-tester' } } }, '2026-12-03')).toBeNull();
    const racine = mkdtempSync(join(tmpdir(), 'v21-'));
    try {
      mkdirSync(join(racine, 'docs', 'conformite'), { recursive: true });
      writeFileSync(join(racine, 'docs', 'conformite', 'RGAA-AUDIT.json'), JSON.stringify(audit));
      const notes = [];
      await migrer({ racine, journal: (n) => notes.push(n), aujourdhui: '2026-12-03' });
      const lu = JSON.parse(readFileSync(join(racine, 'docs', 'conformite', 'VALIDATIONS.json'), 'utf8'));
      expect(lu.format).toBe(1);
      expect(notes[0]).toMatch(/3 statut\(s\) RGAA repris/);
      writeFileSync(join(racine, 'docs', 'conformite', 'VALIDATIONS.json'), '{"garde":true}');
      await migrer({ racine, journal: () => {}, aujourdhui: '2026-12-03' });
      expect(readFileSync(join(racine, 'docs', 'conformite', 'VALIDATIONS.json'), 'utf8')).toBe('{"garde":true}');
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });
});
