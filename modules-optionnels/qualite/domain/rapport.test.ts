import { describe, expect, it } from 'vitest';
import exemple from '../data/exemple.json';
import {
  aTraiter,
  comparerPriorite,
  compter,
  definitionDomaine,
  DOMAINES,
  estPerime,
  niveau,
  pointPrincipal,
  priorites,
  repartition,
  scoreDomaine,
  tendance,
  validerRapport,
  type Controle,
  type Domaine,
  type RapportIntegre,
} from './rapport';

function ctrl(id: string, statut: Controle['statut'], extra: Partial<Controle> = {}): Controle {
  return { id, nom: id, statut, fiabilite: 'verifie', detail: '', preconisation: null, ou: null, effort: null, ...extra };
}
const domaine = (controles: Controle[], id: Domaine['id'] = 'securite'): Domaine => ({ id, limite: '', controles });
const rapport = () => structuredClone(exemple) as unknown as RapportIntegre;

describe('DOMAINES', () => {
  it('liste les 8 domaines dans l’ordre fixe, avec nom, icône et ton', () => {
    expect(DOMAINES.map((d) => d.id)).toEqual([
      'securite',
      'rgpd',
      'accessibilite',
      'sobriete',
      'compatibilite',
      'dependances',
      'robustesse',
      'code',
    ]);
    expect(DOMAINES.map((d) => d.nom)).toEqual([
      'Sécurité',
      'RGPD',
      'Accessibilité',
      'Sobriété',
      'Compatibilité',
      'Dépendances',
      'Robustesse',
      'Qualité du code',
    ]);
    for (const d of DOMAINES) {
      expect(d.icone.length).toBeGreaterThan(10);
      expect(d.ton).toBeTruthy();
    }
    expect(new Set(DOMAINES.map((d) => d.ton)).size).toBe(8);
  });
  it('retrouve la définition d’un domaine', () => {
    expect(definitionDomaine('rgpd').nom).toBe('RGPD');
  });
});

describe('scoreDomaine', () => {
  it('vaut 100 sans contrôle', () => expect(scoreDomaine(domaine([]))).toBe(100));
  it('compte sans écart = 1, à améliorer = ½, non conforme = 0', () => {
    expect(scoreDomaine(domaine([ctrl('a', 'ok'), ctrl('b', 'ameliorer'), ctrl('c', 'nonconforme'), ctrl('d', 'ok')]))).toBe(63);
    expect(scoreDomaine(domaine([ctrl('a', 'nonconforme')]))).toBe(0);
    expect(scoreDomaine(domaine([ctrl('a', 'ameliorer')]))).toBe(50);
    expect(scoreDomaine(domaine([ctrl('a', 'ok')]))).toBe(100);
  });
  it('arrondit à l’entier le plus proche', () => {
    expect(scoreDomaine(domaine([ctrl('a', 'ok'), ctrl('b', 'ok'), ctrl('c', 'nonconforme')]))).toBe(67);
  });
});

describe('niveau', () => {
  it('applique les seuils 85 et 65', () => {
    expect(niveau(100)).toBe('bon');
    expect(niveau(85)).toBe('bon');
    expect(niveau(84)).toBe('surveiller');
    expect(niveau(65)).toBe('surveiller');
    expect(niveau(64)).toBe('corriger');
    expect(niveau(0)).toBe('corriger');
  });
});

describe('repartition et compter', () => {
  it('répartit les contrôles d’un domaine', () => {
    expect(repartition(domaine([ctrl('a', 'ok'), ctrl('b', 'ok'), ctrl('c', 'ameliorer'), ctrl('d', 'nonconforme')]))).toEqual({
      nonconforme: 1,
      ameliorer: 1,
      ok: 2,
    });
  });
  it('compte les contrôles du rapport et ceux à confirmer (déclaratifs non conformes)', () => {
    const r = rapport();
    r.domaines = [
      domaine([
        ctrl('a', 'ok', { fiabilite: 'declaratif' }),
        ctrl('b', 'ameliorer', { fiabilite: 'declaratif' }),
        ctrl('c', 'nonconforme'),
      ]),
      domaine([ctrl('d', 'nonconforme', { fiabilite: 'declaratif' }), ctrl('e', 'ok')], 'rgpd'),
    ];
    expect(compter(r)).toEqual({ nonconforme: 2, ameliorer: 1, ok: 2, aConfirmer: 2, total: 5 });
  });
  it('compte le rapport d’exemple', () => {
    const c = compter(rapport());
    expect(c.total).toBe(37);
    expect(c.nonconforme + c.ameliorer + c.ok).toBe(37);
    expect(c.nonconforme).toBe(3);
  });
});

describe('priorites', () => {
  const r = rapport();
  it('met les non conformes d’abord, puis l’effort faible avant le fort', () => {
    const liste = priorites(r, 100);
    const statuts = liste.map((p) => p.controle.statut);
    expect(statuts.slice(0, 3)).toEqual(['nonconforme', 'nonconforme', 'nonconforme']);
    expect(statuts.slice(3).every((s) => s === 'ameliorer')).toBe(true);
    expect(liste.every((p) => p.controle.statut !== 'ok')).toBe(true);
    expect(liste.map((p) => p.controle.id).slice(0, 2)).toEqual(['base-legale', 'restauration']);
  });
  it('limite à 4 par défaut et accepte un autre nombre', () => {
    expect(priorites(r)).toHaveLength(4);
    expect(priorites(r, 2)).toHaveLength(2);
    expect(priorites(r, 0)).toHaveLength(0);
    expect(priorites(r, -3)).toHaveLength(0);
    expect(aTraiter(r).length).toBe(compter(r).nonconforme + compter(r).ameliorer);
  });
  it('départage par effort (inconnu en dernier) puis par fiabilité', () => {
    const rp = rapport();
    rp.domaines = [
      domaine([
        ctrl('sans-effort', 'ameliorer'),
        ctrl('fort', 'ameliorer', { effort: 'fort' }),
        ctrl('moyen-indicatif', 'ameliorer', { effort: 'moyen', fiabilite: 'indicatif' }),
        ctrl('moyen-verifie', 'ameliorer', { effort: 'moyen', fiabilite: 'verifie' }),
        ctrl('moyen-declaratif', 'ameliorer', { effort: 'moyen', fiabilite: 'declaratif' }),
        ctrl('moyen-heuristique', 'ameliorer', { effort: 'moyen', fiabilite: 'heuristique' }),
        ctrl('faible', 'ameliorer', { effort: 'faible' }),
      ]),
    ];
    expect(priorites(rp, 10).map((p) => p.controle.id)).toEqual([
      'faible',
      'moyen-verifie',
      'moyen-heuristique',
      'moyen-declaratif',
      'moyen-indicatif',
      'fort',
      'sans-effort',
    ]);
  });
  it('rapporte le domaine de chaque priorité', () => {
    expect(priorites(r, 1)[0]?.domaine).toBe('rgpd');
  });
});

describe('comparerPriorite', () => {
  it('place un effort connu avant un effort inconnu, dans les deux sens', () => {
    const connu = ctrl('a', 'ameliorer', { effort: 'fort' });
    const inconnu = ctrl('b', 'ameliorer');
    expect(comparerPriorite(connu, inconnu)).toBeLessThan(0);
    expect(comparerPriorite(inconnu, connu)).toBeGreaterThan(0);
    expect(comparerPriorite(inconnu, ctrl('c', 'ameliorer'))).toBe(0);
  });
});

describe('pointPrincipal', () => {
  it('renvoie le premier contrôle à traiter, ou null sans écart', () => {
    const d = domaine([ctrl('a', 'ok'), ctrl('b', 'ameliorer'), ctrl('c', 'nonconforme')]);
    expect(pointPrincipal(d)?.id).toBe('c');
    expect(pointPrincipal(domaine([ctrl('a', 'ok')]))).toBeNull();
    expect(pointPrincipal(domaine([]))).toBeNull();
  });
});

describe('tendance', () => {
  it('donne l’écart avec la mesure précédente', () => {
    const r = rapport();
    const robustesse = r.domaines.find((d) => d.id === 'robustesse')!;
    expect(tendance(r, 'robustesse')).toBe(scoreDomaine(robustesse) - 86);
  });
  it('vaut null sans mesure précédente, sans score pour le domaine ou sans domaine', () => {
    const r = rapport();
    r.precedent = null;
    expect(tendance(r, 'securite')).toBeNull();
    r.precedent = { date: '2026-01-01', commit: 'abc', scores: { rgpd: 50 } };
    expect(tendance(r, 'securite')).toBeNull();
    r.domaines = [];
    expect(tendance(r, 'rgpd')).toBeNull();
  });
});

describe('estPerime', () => {
  it('est faux quand la version livrée est celle mesurée, sans modification', () => {
    expect(estPerime(rapport())).toBe(false);
  });
  it('est vrai si la version livrée diffère, ou en présence de modifications', () => {
    expect(estPerime({ ...rapport(), versionLivree: 'autre' })).toBe(true);
    expect(estPerime({ ...rapport(), livreAvecModifs: true })).toBe(true);
    expect(estPerime({ ...rapport(), commit: 'inconnu', versionLivree: 'inconnu' })).toBe(true);
    expect(estPerime({ ...rapport(), origine: 'manuel' })).toBe(true);
    expect(estPerime({ ...rapport(), origine: 'check:lot' })).toBe(false);
    expect(estPerime({ ...rapport(), modifsNonCommitees: true })).toBe(true);
  });
});

describe('validerRapport', () => {
  it('accepte le rapport d’exemple', () => {
    expect(validerRapport(exemple)).not.toBeNull();
  });
  it('accepte un rapport sans mesure précédente ni sobriété', () => {
    const r = rapport() as unknown as Record<string, unknown>;
    r.precedent = null;
    r.sobriete = null;
    expect(validerRapport(r)).not.toBeNull();
  });
  it('accepte un rapport sans bilan RGAA (antérieur à la v15), et rejette un bilan mal formé', () => {
    const r = rapport() as unknown as Record<string, unknown>;
    delete r.rgaa;
    expect(validerRapport(r)).not.toBeNull();
    expect(validerRapport({ ...r, rgaa: null })).not.toBeNull();
    const bon = (exemple as unknown as { rgaa: Record<string, unknown> }).rgaa;
    expect(validerRapport({ ...r, rgaa: { ...bon, etat: 'parfait' } })).toBeNull();
    expect(validerRapport({ ...r, rgaa: { ...bon, taux: '90' } })).toBeNull();
    expect(validerRapport({ ...r, rgaa: { ...bon, nonConformites: [{ numero: 1 }] } })).toBeNull();
  });
  it('rejette ce qui n’est pas un objet', () => {
    for (const x of [null, undefined, 3, 'texte', [], true]) expect(validerRapport(x)).toBeNull();
  });
  it('rejette tout format différent de 1', () => {
    expect(validerRapport({ ...exemple, format: 2 })).toBeNull();
    expect(validerRapport({ ...exemple, format: undefined })).toBeNull();
  });
  it.each([
    ['date', 3],
    ['commit', null],
    ['modifsNonCommitees', 'non'],
    ['application', 1],
    ['variante', 1],
    ['versionLivree', 1],
    ['livreAvecModifs', 0],
    ['domaines', {}],
    ['precedent', 'x'],
    ['sobriete', 'x'],
  ])('rejette un champ « %s » invalide', (champ, valeur) => {
    expect(validerRapport({ ...exemple, [champ]: valeur })).toBeNull();
  });
  it('rejette des domaines incomplets, en double, inconnus ou mal formés', () => {
    const base = rapport();
    expect(validerRapport({ ...base, domaines: base.domaines.slice(1) })).toBeNull();
    expect(validerRapport({ ...base, domaines: [...base.domaines.slice(1), base.domaines[1]] })).toBeNull();
    expect(validerRapport({ ...base, domaines: [{ ...base.domaines[0], id: 'inconnu' }, ...base.domaines.slice(1)] })).toBeNull();
    expect(validerRapport({ ...base, domaines: [{ ...base.domaines[0], limite: 3 }, ...base.domaines.slice(1)] })).toBeNull();
    expect(validerRapport({ ...base, domaines: [{ ...base.domaines[0], controles: 'x' }, ...base.domaines.slice(1)] })).toBeNull();
    expect(validerRapport({ ...base, domaines: [null, ...base.domaines.slice(1)] })).toBeNull();
  });
  it('rejette un contrôle mal formé', () => {
    const base = rapport();
    const avec = (c: unknown) =>
      validerRapport({ ...base, domaines: [{ ...base.domaines[0], controles: [c] }, ...base.domaines.slice(1)] });
    const bon = ctrl('a', 'ok');
    expect(avec(bon)).not.toBeNull();
    expect(avec({ ...bon, statut: 'inconnu' })).toBeNull();
    expect(avec({ ...bon, fiabilite: 'inconnue' })).toBeNull();
    expect(avec({ ...bon, effort: 'énorme' })).toBeNull();
    expect(avec({ ...bon, effort: 3 })).toBeNull();
    expect(avec({ ...bon, detail: 3 })).toBeNull();
    expect(avec({ ...bon, preconisation: 3 })).toBeNull();
    expect(avec({ ...bon, ou: 3 })).toBeNull();
    expect(avec({ ...bon, id: 3 })).toBeNull();
    expect(avec({ ...bon, nom: 3 })).toBeNull();
    expect(avec('texte')).toBeNull();
  });
  it('rejette une mesure précédente ou une sobriété mal formée', () => {
    const base = rapport();
    expect(validerRapport({ ...base, precedent: { date: 'x', commit: 'y', scores: { inconnu: 3 } } })).toBeNull();
    expect(validerRapport({ ...base, precedent: { date: 'x', commit: 'y', scores: { rgpd: 'x' } } })).toBeNull();
    expect(validerRapport({ ...base, precedent: { date: 'x', commit: 'y' } })).toBeNull();
    expect(validerRapport({ ...base, precedent: { date: 1, commit: 'y', scores: {} } })).toBeNull();
    expect(validerRapport({ ...base, sobriete: { poidsOuvertureOctets: 'x', ajoutMaxOctets: 0, ecrans: 1 } })).toBeNull();
    expect(validerRapport({ ...base, sobriete: { poidsOuvertureOctets: 1, ajoutMaxOctets: Infinity, ecrans: 1 } })).toBeNull();
  });
});
