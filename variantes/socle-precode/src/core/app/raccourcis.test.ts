// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { actionPourTouche, estChampSaisie } from './raccourcis';

const t = (key: string, mod: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mod,
});

describe('actionPourTouche', () => {
  it('associe les touches simples', () => {
    expect(actionPourTouche(t('/'), false)).toBe('recherche');
    expect(actionPourTouche(t('g'), false)).toBe('gantt');
    expect(actionPourTouche(t('K'), false)).toBe('kanban');
    expect(actionPourTouche(t('p'), false)).toBe('presentation');
    expect(actionPourTouche(t('Escape'), false)).toBe('echap');
    expect(actionPourTouche(t('x'), false)).toBeNull();
  });

  it('Ctrl+K ouvre la palette même dans un champ', () => {
    expect(actionPourTouche(t('k', { ctrlKey: true }), true)).toBe('palette');
    expect(actionPourTouche(t('K', { metaKey: true }), false)).toBe('palette');
  });

  it('ignore les lettres dans un champ ou avec modificateur', () => {
    expect(actionPourTouche(t('g'), true)).toBeNull();
    expect(actionPourTouche(t('/'), true)).toBeNull();
    expect(actionPourTouche(t('p', { ctrlKey: true }), false)).toBeNull();
    expect(actionPourTouche(t('g', { altKey: true }), false)).toBeNull();
    expect(actionPourTouche(t('Escape'), true)).toBe('echap');
  });

  it('Ctrl+Z annule, Ctrl+Y et Ctrl+Maj+Z rétablissent, hors champ de saisie', () => {
    expect(actionPourTouche(t('z', { ctrlKey: true }), false)).toBe('annuler');
    expect(actionPourTouche(t('Z', { metaKey: true }), false)).toBe('annuler');
    expect(actionPourTouche(t('y', { ctrlKey: true }), false)).toBe('retablir');
    expect(actionPourTouche(t('Z', { ctrlKey: true, shiftKey: true }), false)).toBe('retablir');
    expect(actionPourTouche(t('z', { ctrlKey: true }), true)).toBeNull();
    expect(actionPourTouche(t('z'), false)).toBeNull();
    expect(actionPourTouche(t('z', { ctrlKey: true, altKey: true }), false)).toBeNull();
  });
});

describe('estChampSaisie', () => {
  it('reconnaît les champs de saisie', () => {
    const texte = document.createElement('input');
    const caseACocher = document.createElement('input');
    caseACocher.type = 'checkbox';
    expect(estChampSaisie(texte)).toBe(true);
    expect(estChampSaisie(document.createElement('textarea'))).toBe(true);
    expect(estChampSaisie(caseACocher)).toBe(false);
    expect(estChampSaisie(document.createElement('button'))).toBe(false);
    expect(estChampSaisie(null)).toBe(false);
  });
});
