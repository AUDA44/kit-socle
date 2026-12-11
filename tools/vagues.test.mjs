// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { calculer, estimer, lireTache, modeParallele, plafondDuProjet, prochaineVague, vaguesDuLot } from './vagues.mjs';

const dossiers = [];
afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const tache = (id, dependances, modules, toucheSocle = false, expert = false) => ({
  id,
  dependances,
  modules,
  toucheSocle,
  fichiersSocle: [],
  expert,
});

describe('lecture d’une tâche', () => {
  it('lit les dépendances, les modules et le socle touché', () => {
    const t = lireTache(
      'F04',
      '**Lot** : 2 · Ventes · **Module** : `src/modules/propositions/` · **Dépend de** : F02, F03-corr · **Socle touché** : aucun',
    );
    expect(t).toEqual({
      id: 'F04',
      dependances: ['F02', 'F03-corr'],
      modules: ['propositions'],
      toucheSocle: false,
      fichiersSocle: [],
      expert: false,
    });
    expect(lireTache('F08', '**Dépend de** : F03-F04, F05').dependances).toEqual(['F03', 'F04', 'F05']);
    expect(lireTache('F09', '**Module** : `src/modules/a/`\n\n**Exécutant** : Expert · **Raison** : droits').expert).toBe(true);
    expect(lireTache('F09', '**Module** : `src/modules/a/` · **Socle touché** : `src/core/store/`, package.json').fichiersSocle).toEqual([
      'src/core/store/',
      'package.json',
    ]);
    expect(lireTache('F05', '**Module** : `src/modules/a/` · **Socle touché** : src/core/store/ (verrou)').toucheSocle).toBe(true);
    expect(lireTache('F06', '**Module** : `src/modules/a/` et `src/core/ui/` · **Dépend de** : <Sxx, Fxx>').toucheSocle).toBe(true);
    // Gabarit non rempli : aucune dépendance, module inconnu propre à la tâche
    expect(lireTache('F07', '**Module** : `src/modules/<module>/` · **Dépend de** : <Sxx, Fxx>')).toMatchObject({ dependances: [] });
    expect(lireTache('S00', '').toucheSocle).toBe(true);
  });
});

describe('vagues d’un lot', () => {
  it('regroupe les tâches indépendantes de modules différents, dans la limite du plafond', () => {
    const taches = [
      tache('F01', [], ['clients']),
      tache('F02', [], ['produits']),
      tache('F03', [], ['stocks']),
      tache('F04', [], ['tarifs']),
      tache('F05', ['F01', 'F02'], ['ventes']),
    ];
    expect(vaguesDuLot(taches, new Set(), 3).vagues).toEqual([
      ['F01', 'F02', 'F03'],
      ['F04', 'F05'],
    ]);
    expect(vaguesDuLot(taches, new Set(), 2).vagues).toEqual([['F01', 'F02'], ['F03', 'F04'], ['F05']]);
  });

  it('jamais deux tâches du même module ensemble ; une tâche du socle ou Expert est seule', () => {
    const taches = [tache('F01', [], ['a']), tache('F02', [], ['a']), tache('F03', [], ['b'], true), tache('F04', [], ['c'])];
    expect(vaguesDuLot(taches, new Set()).vagues).toEqual([['F01'], ['F02'], ['F03'], ['F04']]);
    const expert = [tache('F01', [], ['a']), tache('F02', [], ['b'], false, true), tache('F03', [], ['c'])];
    expect(vaguesDuLot(expert, new Set()).vagues).toEqual([['F01'], ['F02'], ['F03']]);
  });

  it('ignore les tâches faites, bloque celles qui dépendent d’un lot suivant, refuse un cycle', () => {
    const r = vaguesDuLot([tache('F01', [], ['a']), tache('F02', ['F09'], ['b']), tache('F03', ['F02'], ['c'])], new Set(['F01']));
    expect(r.vagues).toEqual([]);
    expect(r.bloquees.map((b) => b.id)).toEqual(['F02', 'F03']);
    expect(() => vaguesDuLot([tache('F01', ['F02'], ['a']), tache('F02', ['F01'], ['b'])], new Set())).toThrow(/circulaires/);
  });
});

describe('calcul sur un projet', () => {
  const projet = (parallele) => {
    const racine = mkdtempSync(join(tmpdir(), 'vagues-'));
    dossiers.push(racine);
    mkdirSync(join(racine, 'plan', 'tasks'), { recursive: true });
    writeFileSync(join(racine, 'package.json'), JSON.stringify(parallele ? { construction: { parallele } } : {}));
    writeFileSync(
      join(racine, 'plan', 'PROGRESS.md'),
      [
        '## Lot 0 · Socle',
        '- [x] **S00** · Socle → `plan/socle/S00.md`',
        '## Lot 1 · Fiches',
        '- [x] **F01** · Clients → `plan/tasks/F01.md`',
        '- [ ] **F02** · Produits → `plan/tasks/F02.md`',
        '- [ ] **F03** · Stocks → `plan/tasks/F03.md`',
        '## Lot 2 · Ventes',
        '- [ ] **F04** · Ventes → `plan/tasks/F04.md`',
        '- [ ] **F05** · Tableau → `plan/tasks/F05.md`',
      ].join('\n'),
    );
    const t = (id, mod, dep) =>
      writeFileSync(join(racine, 'plan', 'tasks', `${id}.md`), `**Module** : \`src/modules/${mod}/\` · **Dépend de** : ${dep}`);
    t('F01', 'clients', 'S00');
    t('F02', 'produits', 'S00');
    t('F03', 'stocks', 'F02');
    t('F04', 'ventes', 'F01, F03');
    t('F05', 'tableau', 'F01');
    return racine;
  };

  it('calcule les vagues lot par lot (lots précédents supposés faits), la largeur et le gain', () => {
    const c = calculer(projet());
    expect(c.lots.map((l) => [l.lot, l.vagues])).toEqual([
      ['0', []],
      ['1', [['F02'], ['F03']]],
      ['2', [['F04', 'F05']]],
    ]);
    expect(c.largeurMoyenne).toBeCloseTo(4 / 3);
    expect(prochaineVague(c)).toEqual({ lot: '1', taches: ['F02'], plafond: 3 });
  });

  it('estimation réaliste : l’essai v17 (5 tâches de 6 min, 2 processeurs) conclut au séquentiel', () => {
    const essai = {
      lots: [
        { lot: '1', vagues: [['F01', 'F02', 'F03']] },
        { lot: '2', vagues: [['F04', 'F05']] },
      ],
    };
    const petit = estimer(essai, { duree: 6, processeurs: 2 });
    expect(petit.sequentiel).toBe(30);
    expect(petit.parallele).toBeCloseTo(37);
    expect(petit.rentable).toBe(false);
    // Même plan sur 8 processeurs : 11 min gagnées, sous le seuil de 15 min
    expect(estimer(essai, { duree: 6, processeurs: 8 }).rentable).toBe(false);
    // Tâches longues (20 min) sur 8 processeurs : rentable
    expect(estimer(essai, { duree: 20, processeurs: 8 }).rentable).toBe(true);
    // Vagues d'une tâche : jamais de gain
    expect(estimer({ lots: [{ lot: '1', vagues: [['F01'], ['F02']] }] }, { duree: 30, processeurs: 16 }).gagne).toBe(0);
  });

  it('lit le plafond et le mode parallèle dans package.json', () => {
    expect(plafondDuProjet(projet(2))).toBe(2);
    expect(plafondDuProjet(projet(9))).toBe(4);
    expect(modeParallele(projet(2))).toBe(true);
    expect(modeParallele(projet())).toBe(false);
  });

  it('une tâche bloquée n’est pas supposée faite ; prochaine vague refusée si le plan a un trou', () => {
    const racine = projet();
    writeFileSync(join(racine, 'plan', 'tasks', 'F02.md'), '**Module** : `src/modules/produits/` · **Dépend de** : F05');
    const c = calculer(racine);
    expect(c.lots[1].bloquees.map((b) => b.id)).toEqual(['F02', 'F03']);
    expect(c.lots[2].bloquees.map((b) => b.id)).toEqual(['F04']); // F04 dépend de F03, jamais faite
    expect(() => prochaineVague(c)).toThrow(/lot 1 : F02 attend F05/);
    writeFileSync(join(racine, 'plan', 'tasks', 'F02.md'), '**Module** : `src/modules/produits/` · **Dépend de** : F42');
    expect(() => prochaineVague(calculer(racine))).toThrow(/dépendances inconnues dans le plan \(F42\)/);
  });
});
