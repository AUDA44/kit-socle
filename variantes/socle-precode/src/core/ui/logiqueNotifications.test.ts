import { describe, expect, it } from 'vitest';
import {
  compterNonLues,
  formaterDateNotification,
  libelleCloche,
  libellePastille,
  regrouperNotifications,
  type NotificationCentre,
} from './logiqueNotifications';

const N = (id: string, date: string, lue: boolean): NotificationCentre => ({ id, titre: id, date, lue });

describe('regrouperNotifications', () => {
  it('sépare non lues et lues, chaque groupe du plus récent au plus ancien, à égalité dans l’ordre d’origine', () => {
    const r = regrouperNotifications([
      N('a', '2026-11-01', false),
      N('b', '2026-11-05', true),
      N('c', '2026-11-03', false),
      N('d', '2026-11-03', false),
      N('e', '2026-11-04T10:00:00Z', true),
    ]);
    expect(r.aTraiter.map((n) => n.id)).toEqual(['c', 'd', 'a']);
    expect(r.dejaLues.map((n) => n.id)).toEqual(['b', 'e']);
  });

  it('gère une liste vide', () => {
    expect(regrouperNotifications([])).toEqual({ aTraiter: [], dejaLues: [] });
  });
});

describe('pastille et cloche', () => {
  it('compte les non lues', () => {
    expect(compterNonLues([N('a', '2026-11-01', false), N('b', '2026-11-01', true), N('c', '2026-11-01', false)])).toBe(2);
    expect(compterNonLues([])).toBe(0);
  });

  it('plafonne la pastille à 99+', () => {
    expect(libellePastille(3)).toBe('3');
    expect(libellePastille(99)).toBe('99');
    expect(libellePastille(120)).toBe('99+');
  });

  it('formule le nom accessible de la cloche', () => {
    expect(libelleCloche(3)).toBe('3 notifications non lues');
    expect(libelleCloche(1)).toBe('1 notification non lue');
    expect(libelleCloche(0)).toBe('Notifications, aucune non lue');
  });
});

describe('formaterDateNotification', () => {
  it('abrège le mois', () => {
    expect(formaterDateNotification('2026-11-21')).toBe('21 nov. 2026');
    expect(formaterDateNotification('2026-03-01T08:30:00Z')).toBe('1 mars 2026');
    expect(formaterDateNotification('2026-07-14')).toBe('14 juil. 2026');
    expect(formaterDateNotification('hier')).toBe('hier');
  });
});
