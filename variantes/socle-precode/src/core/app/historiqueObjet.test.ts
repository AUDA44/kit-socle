import { describe, expect, it } from 'vitest';
import type { LigneJournal } from '@core/domain/types';
import { texteLigneJournal } from './historiqueObjet';

const ligne = (partiel: Partial<LigneJournal>): LigneJournal => ({
  ts: '2026-11-22T10:00:00.000Z',
  user: 'gestionnaire.demo',
  collection: 'commandes',
  id: 'CMD-010',
  action: 'update',
  avant: null,
  apres: null,
  ...partiel,
});

describe('historique d’un objet', () => {
  it('nomme l’action et, pour une modification, les champs modifiés avec leurs libellés', () => {
    expect(texteLigneJournal(ligne({ action: 'create' }))).toBe('Création');
    expect(texteLigneJournal(ligne({ action: 'delete' }))).toBe('Suppression');
    expect(
      texteLigneJournal(ligne({ avant: { etape: 'detectee', probabilite: 10 }, apres: { etape: 'qualifiee', probabilite: 25 } }), {
        etape: 'Étape',
        probabilite: 'Probabilité',
      }),
    ).toBe('Modification : Étape, Probabilité');
    expect(texteLigneJournal(ligne({ apres: { inconnu: 1 } }))).toBe('Modification : inconnu');
    expect(texteLigneJournal(ligne({ apres: {} }))).toBe('Modification');
    expect(texteLigneJournal(ligne({ action: 'restore' }))).toBe('Restauration');
  });
});
