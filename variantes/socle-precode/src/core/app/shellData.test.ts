import { describe, expect, it } from 'vitest';
import { datationDeSession, dateDeSession, dateDuJour, isoAujourdhui, texteFil } from './shellData';

describe('shellData', () => {
  const maintenant = new Date(2026, 9, 20, 10, 30);

  it('donne la date locale au format ISO', () => {
    expect(isoAujourdhui(maintenant)).toBe('2026-10-20');
  });

  it('respecte ?today= lorsqu’il est valide', () => {
    expect(dateDuJour('2026-10-19', maintenant)).toBe('2026-10-19');
  });

  it('ignore un ?today= invalide ou inexistant', () => {
    expect(dateDuJour(undefined, maintenant)).toBe('2026-10-20');
    expect(dateDuJour('19/10/2026', maintenant)).toBe('2026-10-20');
    expect(dateDuJour('2026-02-30', maintenant)).toBe('2026-10-20');
  });

  it('date de session : ?today= valide, sinon date de la démonstration, sinon date réelle', () => {
    expect(dateDeSession('2026-10-19', '2026-11-22', maintenant)).toBe('2026-10-19');
    expect(dateDeSession(undefined, '2026-11-22', maintenant)).toBe('2026-11-22');
    expect(dateDeSession('2026-02-30', '2026-11-22', maintenant)).toBe('2026-11-22');
    expect(dateDeSession(undefined, null, maintenant)).toBe('2026-10-20');
    // Démonstration ouverte des mois plus tard : la date de référence ne bouge pas.
    expect(dateDeSession(undefined, '2026-11-22', new Date(2027, 4, 2))).toBe('2026-11-22');
  });

  it('datation : démonstration figée (`?today=`, sinon date de référence) ; dossier réel = date du poste qui suit, `?today=` ignoré', () => {
    expect(datationDeSession('demo', '2026-10-19', '2026-11-22', maintenant)).toEqual({ date: '2026-10-19', dateDuPoste: false });
    expect(datationDeSession('demo', undefined, '2026-11-22', maintenant)).toEqual({ date: '2026-11-22', dateDuPoste: false });
    expect(datationDeSession('dossier', '2031-01-01', '2026-11-22', maintenant)).toEqual({ date: '2026-10-20', dateDuPoste: true });
    expect(datationDeSession('dossier', undefined, '2026-11-22', maintenant)).toEqual({ date: '2026-10-20', dateDuPoste: true });
    expect(datationDeSession(null, '2026-10-19', '2026-11-22', maintenant)).toEqual({ date: '2026-10-19', dateDuPoste: false });
  });

  it('compose le fil projet · date en français', () => {
    expect(texteFil('DEMO-2026', '2026-10-19')).toBe('DEMO-2026 · lundi 19 octobre');
  });
});
