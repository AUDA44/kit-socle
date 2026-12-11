import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agreger, blocValidations, entree, IDENTIFIANTS_VIGIE } from './validations-vigie.mjs';

const AUJOURDHUI = '2026-12-03';
let n = 0;
const v = (critere, reponse, extra = {}) => ({
  id: `VQ-${String(++n).padStart(3, '0')}`,
  type: 'validation',
  critere,
  ecran: null,
  reponse,
  justification: 'Vérifié avec l’équipe (exemple fictif)',
  preuve: reponse === 'oui' ? 'https://exemple.test/preuve' : '',
  par: 'Alice Exemple',
  le: '2026-11-20',
  ...extra,
});

/** Toutes les clés présentes, à toute profondeur. */
function cles(x, out = new Set()) {
  if (x && typeof x === 'object')
    for (const [k, val] of Object.entries(x)) {
      out.add(k);
      cles(val, out);
    }
  return out;
}

function projetFictif() {
  const racine = mkdtempSync(join(tmpdir(), 'vigie-'));
  mkdirSync(join(racine, 'docs', 'conformite'), { recursive: true });
  mkdirSync(join(racine, 'plan', 'relectures'), { recursive: true });
  const enregistrements = [
    v('rgpd-1', 'oui'),
    v('rgpd-4', 'oui', { preuve: '' }), // incomplet : « oui » sans preuve
    v('rgpd-2', 'non', { justification: '' }), // incomplet : sans justification
    v('rgpd-3', 'non', { par: '' }), // incomplet : sans auteur
    v('rgpd-5', 'na', { justification: 'Aucune donnée sur des personnes (exemple fictif)' }),
    v('rgpd-10', 'oui', { le: '2099-01-01' }), // daté dans le futur
    v('rgesn-1.1', 'non'),
    v('rgesn-1.1', 'oui', { le: '2026-11-25' }), // la dernière réponse compte
    v('exploitation-1', 'oui'),
    v('a11y-lecteur', 'oui'),
    v('rgesn-4.2', 'oui'), // pas d'équivalent Vigie : non exporté
    ...['5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '5.7'].map((x, i) =>
      v(`rgesn-${x}`, i < 2 ? 'oui' : 'na', { justification: `Contenu ${x} (exemple fictif)`, le: `2026-11-1${i}` }),
    ),
    v('rgaa-1.1', 'oui', { ecran: 'accueil' }), // réponse par écran : la grille RGAA vient de RGAA-AUDIT.json
    {
      id: 'AUD-001',
      type: 'audit-externe',
      referentiel: 'RGAA 4.1.2',
      organisme: 'Cabinet fictif',
      date: '2026-10-01',
      taux: 72.5,
      lien: 'https://exemple.test/audit',
      par: 'Alice Exemple',
      le: '2026-10-02',
    },
  ];
  writeFileSync(
    join(racine, 'docs', 'conformite', 'VALIDATIONS.json'),
    JSON.stringify({ format: 1, exporteLe: AUJOURDHUI, enregistrements }),
  );
  writeFileSync(
    join(racine, 'docs', 'conformite', 'RGAA-AUDIT.json'),
    JSON.stringify({
      version: 1,
      referentiel: 'RGAA 4.1.2',
      perimetre: 'Accueil',
      auditeur: 'Cabinet fictif',
      date: '2026-11-01',
      criteres: {
        1.1: {
          statut: 'conforme',
          commentaire: 'Alternatives présentes',
          auteur: 'Bob Exemple',
          date: '2026-11-01',
          preuve: 'capture-1.png',
        },
        1.2: { statut: 'non-conforme', commentaire: 'Image décorative restituée', auteur: 'Bob Exemple', date: '2026-11-01' },
        1.3: { statut: 'non-applicable', commentaire: 'Aucune image porteuse de texte', auteur: 'Bob Exemple', date: '2026-11-01' },
        1.4: { statut: 'conforme', commentaire: 'Sans preuve', auteur: 'Bob Exemple', date: '2026-11-01' },
        1.5: { statut: 'non-conforme', commentaire: '' },
        1.6: { statut: 'a-tester', commentaire: '' },
      },
    }),
  );
  writeFileSync(
    join(racine, 'plan', 'relectures', 'lot-1.md'),
    '# Relecture du lot 1 — 2026-11-28 — Opus 5.5 — indépendante : oui\nDiff : lot-1-debut..abc1234   ·   check:lot : vert\n\nVerdict : lot accepté\n',
  );
  writeFileSync(
    join(racine, 'plan', 'relectures', 'lot-2.md'),
    '# Relecture du lot 2 — 2026-11-30 — Opus 5.5 — indépendante : non\nDiff : abc1234..def5678\n\nVerdict : lot accepté\n',
  );
  return racine;
}

describe('bloc « validations » au format de Vigie', () => {
  it('respecte le format vigie-validations v1, sans aucun champ d’état, de statut ni de fiabilité', () => {
    const racine = projetFictif();
    try {
      const b = blocValidations(racine, 'Application fictive', AUJOURDHUI);
      expect(Object.keys(b)).toEqual(['format', 'version', 'projet', 'criteres', 'rgaa', 'auditExterne']);
      expect(b).toMatchObject({ format: 'vigie-validations', version: 1, projet: 'Application fictive' });
      for (const interdit of ['etat', 'statut', 'fiabilite']) expect(cles(b).has(interdit)).toBe(false);
      for (const id of Object.keys(b.criteres)) expect(IDENTIFIANTS_VIGIE).toContain(id);
      for (const e of [...Object.values(b.criteres), ...Object.values(b.rgaa).flatMap((p) => Object.values(p))]) {
        expect(['oui', 'non', 'na']).toContain(e.reponse);
        expect(e.auteur).not.toBe('');
        expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(e.justification).not.toBe('');
        if (e.reponse === 'oui') expect(e.preuve).not.toBe('');
      }
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });

  it('écarte les saisies incomplètes ou datées dans le futur, garde la dernière réponse', () => {
    const racine = projetFictif();
    try {
      const { criteres } = blocValidations(racine, 'Application fictive', AUJOURDHUI);
      expect(Object.keys(criteres).sort()).toEqual(
        ['a11y-lecteur', 'relecture', 'rgesn-contenus', 'rgesn-sauvegardes', 'rgesn-utilite', 'rgpd-droits', 'rgpd-registre'].sort(),
      );
      expect(criteres['rgesn-utilite']).toMatchObject({ reponse: 'oui', date: '2026-11-25' });
      expect(criteres['rgpd-droits']).toMatchObject({ reponse: 'na', preuve: '' });
      expect(criteres['rgesn-contenus']).toMatchObject({ reponse: 'oui', date: '2026-11-16' });
      expect(criteres['rgesn-contenus'].justification).toContain('5.7 : Contenu 5.7');
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });

  it('RGAA depuis RGAA-AUDIT.json : seuls les critères avec auteur, date, justification (et preuve pour « oui »)', () => {
    const racine = projetFictif();
    try {
      const { rgaa } = blocValidations(racine, 'Application fictive', AUJOURDHUI);
      expect(Object.keys(rgaa)).toEqual(['Accueil']);
      expect(Object.keys(rgaa.Accueil)).toEqual(['1.1', '1.2', '1.3']);
      expect(rgaa.Accueil['1.1']).toEqual({
        reponse: 'oui',
        auteur: 'Bob Exemple',
        date: '2026-11-01',
        justification: 'Alternatives présentes',
        preuve: 'capture-1.png',
      });
      expect(rgaa.Accueil['1.3'].reponse).toBe('na');
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });

  it('relecture : seulement acceptée et indépendante, avec l’empreinte de la version relue ; audit externe repris', () => {
    const racine = projetFictif();
    try {
      const b = blocValidations(racine, 'Application fictive', AUJOURDHUI);
      expect(b.criteres.relecture).toMatchObject({ reponse: 'oui', auteur: 'Opus 5.5', date: '2026-11-28', empreinte: 'abc1234' });
      expect(b.auditExterne).toEqual({ organisme: 'Cabinet fictif', date: '2026-10-01', taux: 72.5, lien: 'https://exemple.test/audit' });
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });

  it('projet sans aucune validation : bloc vide mais valide', () => {
    const racine = mkdtempSync(join(tmpdir(), 'vigie-'));
    try {
      expect(blocValidations(racine, 'Vide', AUJOURDHUI)).toEqual({
        format: 'vigie-validations',
        version: 1,
        projet: 'Vide',
        criteres: {},
        rgaa: {},
        auditExterne: null,
      });
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });

  it('entrée et agrégat : règles de complétude', () => {
    const base = { auteur: 'A', date: '2026-11-01', justification: 'J', preuve: '' };
    expect(entree({ ...base, reponse: 'oui' }, AUJOURDHUI)).toBeNull();
    expect(entree({ ...base, reponse: 'na', justification: ' ' }, AUJOURDHUI)).toBeNull();
    expect(entree({ ...base, reponse: 'peut-etre' }, AUJOURDHUI)).toBeNull();
    expect(entree({ ...base, reponse: 'non' }, AUJOURDHUI)).toEqual({ ...base, reponse: 'non' });
    const oui = entree({ ...base, reponse: 'oui', preuve: 'p' }, AUJOURDHUI);
    const non = entree({ ...base, reponse: 'non' }, AUJOURDHUI);
    expect(agreger([oui, non], ['5.1', '5.2']).reponse).toBe('non');
    expect(agreger([oui, null], ['5.1', '5.2'])).toBeNull();
  });
});
