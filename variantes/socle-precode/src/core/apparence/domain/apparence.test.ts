import { describe, expect, it } from 'vitest';
import { PARAMETRES_APPARENCE_DEFAUT } from '@core/themes';
import { apparenceDepuisDocuments, documentApparence, memeApparence, remplacerDocumentApparence } from './apparence';

describe('apparence de l’application (S12)', () => {
  it('sans document ou document illisible : valeurs par défaut', () => {
    expect(apparenceDepuisDocuments([])).toEqual(PARAMETRES_APPARENCE_DEFAUT);
    expect(apparenceDepuisDocuments([{ id: 'apparence', mode: 'violet' } as never])).toEqual(PARAMETRES_APPARENCE_DEFAUT);
  });

  it('lit le document « apparence » et ignore les autres paramètres', () => {
    const lu = apparenceDepuisDocuments([{ id: 'autre' }, { id: 'apparence', theme: 'glassy', mode: 'sombre' } as never]);
    expect(lu.theme).toBe('glassy');
    expect(lu.mode).toBe('sombre');
  });

  it('document enregistré : paramètres validés, auteur et date', () => {
    const doc = documentApparence({ ...PARAMETRES_APPARENCE_DEFAUT, theme: 'glassy' }, 'admin', '2026-11-21T10:00:00.000Z');
    expect(doc).toMatchObject({ id: 'apparence', theme: 'glassy', modifiePar: 'admin', modifieLe: '2026-11-21T10:00:00.000Z' });
  });

  it('remplace le document sans toucher aux autres, et compare deux réglages', () => {
    const docs = [
      { id: 'autre', x: 1 },
      { id: 'apparence', x: 2 },
    ];
    expect(remplacerDocumentApparence(docs, { id: 'apparence', x: 3 })).toEqual([
      { id: 'autre', x: 1 },
      { id: 'apparence', x: 3 },
    ]);
    expect(memeApparence(PARAMETRES_APPARENCE_DEFAUT, { ...PARAMETRES_APPARENCE_DEFAUT })).toBe(true);
    expect(memeApparence(PARAMETRES_APPARENCE_DEFAUT, { ...PARAMETRES_APPARENCE_DEFAUT, decor: !PARAMETRES_APPARENCE_DEFAUT.decor })).toBe(
      false,
    );
  });
});
