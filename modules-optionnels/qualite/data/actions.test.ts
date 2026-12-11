import { describe, expect, it } from 'vitest';
import type { EnregistrementQualite, ValidationCritere } from '../domain/validation';
import { aImporter, prochainId } from './actions';

const rep = (id: string, critere: string, reponse: ValidationCritere['reponse']): ValidationCritere => ({
  id,
  type: 'validation',
  critere,
  ecran: null,
  reponse,
  justification: '',
  preuve: reponse === 'oui' ? 'https://exemple.test/preuve' : '',
  par: 'qualite.test',
  le: '2026-11-20',
});

describe('import des validations', () => {
  it('identifiant suivant par type', () => {
    expect(prochainId([rep('VQ-004', 'a', 'non')], 'validation')).toBe('VQ-005');
    expect(prochainId([], 'audit-externe')).toBe('AUD-001');
  });
  it('identifiants neufs, doublons de contenu ignorés (même venus d’un autre fichier)', () => {
    const existant = rep('VQ-001', 'a', 'non');
    const entrants: EnregistrementQualite[] = [{ ...existant, id: 'VQ-007' }, rep('VQ-001', 'b', 'oui'), rep('VQ-009', 'b', 'oui')];
    const nouveaux = aImporter([existant], entrants);
    expect(nouveaux).toHaveLength(1);
    expect(nouveaux[0]).toMatchObject({ id: 'VQ-002', critere: 'b' });
  });
});
