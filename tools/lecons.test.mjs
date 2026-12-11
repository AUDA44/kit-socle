// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exporter, lireLecons, principal } from './lecons.mjs';

const TEXTE = `# Leçons

_Une ligne par leçon : \`- AAAA-MM-JJ · <règle> · <contexte>\`._

## diagnostic

- 2026-12-10 · Une date « aujourd'hui » se passe en paramètre, jamais lue du système · test rouge le 1er du mois

## evolution-donnees

- 2026-12-11 · Un champ renommé garde une migration et un test à l'ancien format
- 2026-12-12 · Contacter jean.dupont@exemple.fr avant toute migration · cas réel

## autres
`;

describe('leçons (v23)', () => {
  let racine;
  afterEach(() => {
    vi.restoreAllMocks();
    if (racine) rmSync(racine, { recursive: true, force: true });
  });

  it('lit une leçon par ligne, rangée sous son skill, avec ou sans contexte', () => {
    const lecons = lireLecons(TEXTE);
    expect(lecons).toHaveLength(3);
    expect(lecons[0]).toEqual({
      skill: 'diagnostic',
      date: '2026-12-10',
      regle: "Une date « aujourd'hui » se passe en paramètre, jamais lue du système",
      contexte: 'test rouge le 1er du mois',
    });
    expect(lecons[1]).toMatchObject({ skill: 'evolution-donnees', contexte: '' });
  });

  it('exporte les règles sans leur contexte et écarte ce qui ressemble à une donnée', () => {
    const { export: sortie, ecartees } = exporter(lireLecons(TEXTE), { kit: 'v23', aujourdhui: '2026-12-13' });
    expect(sortie).toMatchObject({ format: 1, kit: 'v23', exporteLe: '2026-12-13' });
    expect(sortie.lecons).toHaveLength(2);
    expect(JSON.stringify(sortie)).not.toContain('test rouge');
    expect(ecartees).toEqual([expect.objectContaining({ skill: 'evolution-donnees', raison: 'adresse e-mail' })]);
  });

  it('écarte téléphone, IBAN et nom de société ; signale les lignes mal formées ; ignore les blocs de code', () => {
    const texte = [
      '## autres',
      '- 2026-12-10 · Appeler le 06 12 34 56 78 avant la mise en service',
      '- 2026-12-10 · Virement vers FR76 3000 6000 0112 3456 7890 189 refusé',
      '- 2026-12-10 · La SARL Dupont veut des exports mensuels',
      '- 2026-12-10 · Un export se teste sur un classeur fictif',
      '* 2026-12-10 · mauvaise puce',
      '```',
      '## pas-un-skill',
      '- 2026-12-10 · dans un bloc de code',
      '```',
    ].join('\n');
    const malformees = [];
    const lecons = lireLecons(texte, malformees);
    expect(lecons).toHaveLength(4);
    expect(malformees).toEqual(['* 2026-12-10 · mauvaise puce']);
    const { export: sortie, ecartees } = exporter(lecons, { aujourdhui: '2026-12-13' });
    expect(sortie.lecons.map((l) => l.regle)).toEqual(['Un export se teste sur un classeur fictif']);
    expect(ecartees.map((e) => e.raison)).toEqual(['numéro (téléphone ?)', 'IBAN', 'nom de personne ou de société']);
  });

  it('écrit reports/lecons-<date>.json, et ne fait rien sans leçon', () => {
    racine = mkdtempSync(join(tmpdir(), 'lecons-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(principal(racine, '2026-12-13')).toBe(0);
    mkdirSync(join(racine, 'plan'));
    writeFileSync(join(racine, 'plan/LECONS.md'), '# Leçons\n\n## diagnostic\n');
    principal(racine, '2026-12-13');
    expect(existsSync(join(racine, 'reports/lecons-2026-12-13.json'))).toBe(false);
    writeFileSync(join(racine, 'plan/LECONS.md'), TEXTE);
    principal(racine, '2026-12-13');
    const sortie = JSON.parse(readFileSync(join(racine, 'reports/lecons-2026-12-13.json'), 'utf8'));
    expect(sortie.lecons.map((l) => l.skill)).toEqual(['diagnostic', 'evolution-donnees']);
  });
});
