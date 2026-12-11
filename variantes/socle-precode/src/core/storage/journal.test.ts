import { describe, expect, it } from 'vitest';
import type { LigneJournal } from '@core/domain/types';
import { correspond, diffCollections, diffObjets, egal, fichierJournalDe, Journal } from './journal';
import { MemoryAdapter } from './memoryAdapter';
import { DOSSIER } from './testOutils';

const ligne = (ts: string, partiel: Partial<LigneJournal> = {}): LigneJournal => ({
  ts,
  user: 'h.martin',
  collection: 'tickets',
  id: 'ANO-031',
  action: 'update',
  avant: { statut: 'Ouvert' },
  apres: { statut: 'En cours' },
  ...partiel,
});

describe('diff', () => {
  it('égalité profonde indépendante de l’ordre des clés', () => {
    expect(egal({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(egal({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(egal([1, 2], [2, 1])).toBe(false);
    expect(egal({ a: null }, {})).toBe(false);
  });

  it('diff champ à champ : seuls les champs modifiés, champ supprimé → null', () => {
    expect(diffObjets({ a: 1, b: 2, c: { x: 1 } }, { a: 1, b: 3, d: 'nouveau' })).toEqual({
      avant: { b: 2, c: { x: 1 }, d: null },
      apres: { b: 3, c: null, d: 'nouveau' },
    });
    expect(diffObjets({ a: [1] }, { a: [1] })).toBeNull();
  });

  it('diff de collections : création, modification, suppression', () => {
    const avant = [
      { id: 'a', v: 1 },
      { id: 'b', v: 1 },
      { id: 'c', v: 1 },
    ];
    const apres = [
      { id: 'a', v: 1 },
      { id: 'b', v: 2 },
      { id: 'd', v: 1 },
    ];
    expect(diffCollections(avant, apres, (o) => o.id)).toEqual([
      { id: 'b', action: 'update', avant: { v: 1 }, apres: { v: 2 } },
      { id: 'd', action: 'create', avant: null, apres: { id: 'd', v: 1 } },
      { id: 'c', action: 'delete', avant: { id: 'c', v: 1 }, apres: null },
    ]);
  });
});

describe('journal', () => {
  it('un fichier par mois', () => {
    expect(fichierJournalDe('2026-10-20T08:00:00.000Z')).toBe('2026-10.ndjson');
  });

  it('ajoute sans réécrire les lignes existantes, lit triées et filtrées', async () => {
    const adapter = new MemoryAdapter();
    let verrouillages = 0;
    const journal = new Journal(adapter, DOSSIER, (fn) => {
      verrouillages++;
      return fn();
    });
    await journal.ajouter([ligne('2026-10-20T09:00:00.000Z'), ligne('2026-09-30T23:00:00.000Z', { user: 'c.roy' })]);
    await journal.ajouter([ligne('2026-10-20T08:00:00.000Z', { action: 'create', avant: null, id: 'ANO-032' })]);
    await journal.ajouter([]);
    expect(verrouillages).toBe(2);
    expect(await journal.mois()).toEqual(['2026-09', '2026-10']);
    const octobre = (await adapter.readText(`${DOSSIER}/_journal/2026-10.ndjson`))?.text ?? '';
    expect(octobre.split('\n')).toHaveLength(3);
    expect(octobre.startsWith(JSON.stringify(ligne('2026-10-20T09:00:00.000Z')))).toBe(true);

    const tout = await journal.lire();
    expect(tout.lignes.map((l) => l.ts)).toEqual(['2026-09-30T23:00:00.000Z', '2026-10-20T08:00:00.000Z', '2026-10-20T09:00:00.000Z']);
    expect((await journal.lire({ user: 'c.roy' })).lignes).toHaveLength(1);
    expect((await journal.lire({ id: 'ANO-032' })).lignes).toHaveLength(1);
    expect((await journal.lire({ action: ['create', 'delete'] })).lignes).toHaveLength(1);
    expect((await journal.lire({ depuis: '2026-10-01T00:00:00.000Z' })).lignes).toHaveLength(2);
    expect((await journal.lire({ jusqua: '2026-10-20T08:30:00.000Z' })).lignes).toHaveLength(2);
    expect((await journal.lire({ texte: 'ano-032' })).lignes).toHaveLength(1);
  });

  it('les lignes illisibles (édition manuelle) sont comptées et ignorées', async () => {
    const adapter = new MemoryAdapter();
    await adapter.writeText(
      `${DOSSIER}/_journal/2026-10.ndjson`,
      `${JSON.stringify(ligne('2026-10-20T09:00:00.000Z'))}\npas du json\n{"ts":"x"}`,
    );
    const journal = new Journal(adapter, DOSSIER, (fn) => fn());
    await journal.ajouter([ligne('2026-10-20T10:00:00.000Z')]);
    const lecture = await journal.lire();
    expect(lecture.lignes).toHaveLength(2);
    expect(lecture.invalides).toBe(2);
  });

  it('filtre par collection multiple', () => {
    const l = ligne('2026-10-20T09:00:00.000Z');
    expect(correspond(l, { collection: ['tickets', 'taches'] })).toBe(true);
    expect(correspond(l, { collection: 'taches' })).toBe(false);
  });
});
