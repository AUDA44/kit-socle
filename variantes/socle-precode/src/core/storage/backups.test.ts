import { describe, expect, it } from 'vitest';
import { copierAvantEcriture, derniereCopieValide, horodatageCopie, listerCopies, lireNomCopie } from './backups';
import { MemoryAdapter } from './memoryAdapter';
import { DOSSIER, T0 } from './testOutils';

describe('copies avant écriture', () => {
  it('nom horodaté en UTC', () => {
    expect(horodatageCopie(Date.parse('2026-10-20T09:15:03.400Z'))).toBe('20261020-091503');
    expect(lireNomCopie('20261020-091503_3.json', 'x')).toEqual({
      nom: '20261020-091503_3.json',
      chemin: 'x/20261020-091503_3.json',
      date: '2026-10-20T09:15:03.000Z',
      rang: 3,
    });
    expect(lireNomCopie('notes.txt', 'x')).toBeNull();
  });

  it('plusieurs copies dans la même seconde ne s’écrasent pas ; tri du plus récent au plus ancien', async () => {
    const adapter = new MemoryAdapter();
    expect(await copierAvantEcriture(adapter, DOSSIER, 'tickets', 'v1', T0)).toBe(
      `${DOSSIER}/_backups/fichiers/tickets/20261020-080000.json`,
    );
    await copierAvantEcriture(adapter, DOSSIER, 'tickets', 'v2', T0 + 200);
    await copierAvantEcriture(adapter, DOSSIER, 'tickets', 'v3', T0 + 1_000);
    const copies = await listerCopies(adapter, DOSSIER, 'tickets');
    expect(copies.map((c) => c.nom)).toEqual(['20261020-080001.json', '20261020-080000_2.json', '20261020-080000.json']);
    expect((await adapter.readText(copies[1]?.chemin ?? ''))?.text).toBe('v2');
  });

  it('rotation au-delà du maximum', async () => {
    const adapter = new MemoryAdapter();
    for (let i = 0; i < 5; i++) await copierAvantEcriture(adapter, DOSSIER, 'tickets', `v${i}`, T0 + i * 1_000, 3);
    const copies = await listerCopies(adapter, DOSSIER, 'tickets');
    expect(copies.map((c) => c.nom)).toEqual(['20261020-080004.json', '20261020-080003.json', '20261020-080002.json']);
  });

  it('dernière copie valide : ignore les copies elles-mêmes invalides', async () => {
    const adapter = new MemoryAdapter();
    await copierAvantEcriture(adapter, DOSSIER, 'tickets', 'bon', T0);
    await copierAvantEcriture(adapter, DOSSIER, 'tickets', 'mauvais', T0 + 1_000);
    const trouve = await derniereCopieValide(adapter, DOSSIER, 'tickets', (t) => t === 'bon');
    expect(trouve?.copie.nom).toBe('20261020-080000.json');
    expect(trouve?.texte).toBe('bon');
    expect(await derniereCopieValide(adapter, DOSSIER, 'tickets', () => false)).toBeNull();
  });
});
