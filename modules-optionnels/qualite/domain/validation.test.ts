import { describe, expect, it } from 'vitest';
import exemple from '../data/exemple.json';
import { CRITERES, critere, FAMILLES, type CritereManuel } from './criteres';
import type { Controle, RapportQualite } from './rapport';
import {
  ajouterMois,
  bilanQualite,
  dernierAuditExterne,
  dernieresReponses,
  echantillonCourant,
  estExpiree,
  estRecevable,
  etatCritere,
  peutValiderQualite,
  phraseScore,
  problemeReponse,
  qualificatif,
  tauxRgaa,
  type AuditExterne,
  type ContexteAuto,
  type EnregistrementQualite,
  type ValidationCritere,
} from './validation';

const AUJOURDHUI = '2026-12-03';
let n = 0;
function rep(critereId: string, reponse: ValidationCritere['reponse'], extra: Partial<ValidationCritere> = {}): ValidationCritere {
  n += 1;
  return {
    id: `VQ-${String(n).padStart(3, '0')}`,
    type: 'validation',
    critere: critereId,
    ecran: null,
    reponse,
    justification: reponse === 'na' ? 'Pas de vidéo dans le service' : '',
    preuve: reponse === 'oui' ? 'https://exemple.test/preuve' : '',
    par: 'qualite.test',
    le: '2026-11-20',
    ...extra,
  };
}
const ctrl = (id: string, statut: Controle['statut'], fiabilite: Controle['fiabilite'] = 'verifie'): Controle => ({
  id,
  nom: id,
  statut,
  fiabilite,
  detail: '',
  preconisation: null,
  ou: null,
  effort: null,
});
/** Rapport dont seul le domaine `id` a des contrôles. */
const rapportAvec = (controles: Controle[], id: string = 'sobriete'): RapportQualite => {
  const r = structuredClone(exemple) as unknown as RapportQualite;
  r.domaines = r.domaines.map((d) => ({ ...d, controles: d.id === id ? controles : [] }));
  return r;
};
const sansAuto: ContexteAuto = { rapport: null, prouvant: false };
const reponses = (enr: EnregistrementQualite[]) => dernieresReponses(enr, AUJOURDHUI);
const c1: CritereManuel = {
  id: 'essai-1',
  famille: 'rgpd',
  numero: '1',
  titre: 'Essai',
  reference: 'RGPD',
  consigne: '',
  domaine: 'rgpd',
  validiteMois: 6,
  grain: 'application',
};
const manuel = (id: string, famille: CritereManuel['famille'], domaine: CritereManuel['domaine']): CritereManuel => ({
  ...c1,
  id,
  famille,
  domaine,
});

describe('critères', () => {
  it('compte 106 critères RGAA, 78 RGESN, identifiants uniques, chacun dans une famille connue', () => {
    expect(CRITERES.filter((c) => c.famille === 'rgaa')).toHaveLength(106);
    expect(CRITERES.filter((c) => c.famille === 'rgesn')).toHaveLength(78);
    expect(CRITERES.filter((c) => c.famille === 'asvs')).toHaveLength(70);
    expect(CRITERES.filter((c) => c.famille === 'asvs').every((c) => c.domaine === 'securite' && !c.couvertPar)).toBe(true);
    expect(new Set(CRITERES.map((c) => c.id)).size).toBe(CRITERES.length);
    const familles = FAMILLES.map((f) => f.id);
    for (const c of CRITERES) {
      expect(familles).toContain(c.famille);
      expect(c.reference.length).toBeGreaterThan(0);
      expect(c.validiteMois).toBeGreaterThan(0);
    }
  });
  it('les critères RGAA portent leur correspondance WCAG 2.1 (celle du RGAA 4.1.2) et se valident écran par écran', () => {
    const c = critere('rgaa-1.1')!;
    expect(c.grain).toBe('ecran');
    expect(c.wcag).toContain('1.1.1');
    expect(c.reference).toContain('WCAG 2.1 1.1.1');
  });
  it('aucune règle axe ne rend un critère RGAA « couvert » : elles n’en vérifient qu’une partie', () => {
    expect(CRITERES.filter((c) => c.famille === 'rgaa' && c.couvertPar)).toHaveLength(0);
    expect(CRITERES.filter((c) => c.reglesAxe?.length).length).toBeGreaterThan(0);
  });
  it('la charte Orange ne compte pas dans l’accessibilité', () => {
    expect(critere('charte-orange-1')!.domaine).not.toBe('accessibilite');
  });
});

describe('dates et recevabilité', () => {
  it('ajoute des mois en bornant à la fin du mois', () => {
    expect(ajouterMois('2026-01-31', 1)).toBe('2026-02-28');
    expect(ajouterMois('2026-11-20', 6)).toBe('2027-05-20');
    expect(ajouterMois('2026-12-15', 12)).toBe('2027-12-15');
  });
  it('une réponse expire le jour où sa validité est atteinte', () => {
    expect(estExpiree(rep('x', 'oui', { le: '2026-06-03' }), c1, AUJOURDHUI)).toBe(true);
    expect(estExpiree(rep('x', 'oui', { le: '2026-06-04' }), c1, AUJOURDHUI)).toBe(false);
  });
  it('une réponse datée dans le futur n’est pas recevable', () => {
    expect(estRecevable(rep('x', 'oui', { le: '2099-01-01' }), AUJOURDHUI)).toBe(false);
    expect(estRecevable(rep('x', 'oui', { le: AUJOURDHUI }), AUJOURDHUI)).toBe(true);
  });
  it('refuse « Oui » sans preuve, « Non applicable » sans justification et toute déclaration d’un critère couvert par les tests', () => {
    expect(problemeReponse({ reponse: 'oui', preuve: ' ', justification: '' }, c1)).toMatch(/preuve/);
    expect(problemeReponse({ reponse: 'na', preuve: '', justification: '' }, c1)).toMatch(/justification/);
    expect(problemeReponse({ reponse: 'non', preuve: '', justification: '' }, c1)).toBeNull();
    expect(problemeReponse({ reponse: 'oui', preuve: 'x', justification: '' }, critere('rgesn-6.1')!)).toMatch(/tests/);
  });
});

describe('états d’un critère', () => {
  it('la dernière réponse enregistrée compte, quelle que soit sa date ; une réponse datée dans le futur est ignorée', () => {
    const r = reponses([rep('essai-1', 'oui', { le: '2026-11-02' }), rep('essai-1', 'non', { le: '2026-11-01' })]);
    expect(etatCritere(c1, r, [], sansAuto, AUJOURDHUI)).toBe('non');
    const futur = reponses([rep('essai-1', 'non'), rep('essai-1', 'oui', { le: '2099-01-01' })]);
    expect(etatCritere(c1, futur, [], sansAuto, AUJOURDHUI)).toBe('non');
  });
  it('sans preuve ou sans justification, le critère reste non évalué', () => {
    expect(etatCritere(c1, reponses([rep('essai-1', 'oui', { preuve: '' })]), [], sansAuto, AUJOURDHUI)).toBe('non-evalue');
    expect(etatCritere(c1, reponses([rep('essai-1', 'na', { justification: '' })]), [], sansAuto, AUJOURDHUI)).toBe('non-evalue');
  });
  it('une déclaration expirée compte comme expirée', () => {
    expect(etatCritere(c1, reponses([rep('essai-1', 'oui', { le: '2026-01-01' })]), [], sansAuto, AUJOURDHUI)).toBe('expire');
  });
  it('un déclaré ne devient jamais prouvé, même avec un rapport prouvant', () => {
    expect(etatCritere(c1, reponses([rep('essai-1', 'oui')]), [], { rapport: rapportAvec([]), prouvant: true }, AUJOURDHUI)).toBe(
      'declare',
    );
  });
  it('un critère couvert par les tests : prouvé seulement si tous ses contrôles sont sans écart, vérifiés, sur un rapport prouvant', () => {
    const c = critere('rgesn-6.1')!;
    const ok = rapportAvec([ctrl('dom', 'ok'), ctrl('requetes', 'ok'), ctrl('poids', 'ok')]);
    const vide = new Map();
    expect(etatCritere(c, vide, [], { rapport: ok, prouvant: true }, AUJOURDHUI)).toBe('prouve');
    expect(etatCritere(c, vide, [], { rapport: ok, prouvant: false }, AUJOURDHUI)).toBe('non-evalue');
    const ko = rapportAvec([ctrl('dom', 'ok'), ctrl('requetes', 'ameliorer'), ctrl('poids', 'ok')]);
    expect(etatCritere(c, vide, [], { rapport: ko, prouvant: true }, AUJOURDHUI)).toBe('echec');
    expect(etatCritere(c, vide, [], sansAuto, AUJOURDHUI)).toBe('non-evalue');
    expect(etatCritere(c, reponses([rep('rgesn-6.1', 'oui')]), [], { rapport: ko, prouvant: true }, AUJOURDHUI)).toBe('echec');
  });
  it('RGAA écran par écran : non dès qu’un écran est non, non évalué tant qu’un écran manque, NA si tous NA', () => {
    const c = critere('rgaa-1.1')!;
    const ecrans = [{ id: 'accueil' }, { id: 'liste' }];
    const r = (a: ValidationCritere['reponse'] | null, b: ValidationCritere['reponse'] | null) =>
      reponses(
        [a && rep('rgaa-1.1', a, { ecran: 'accueil' }), b && rep('rgaa-1.1', b, { ecran: 'liste' })].filter(
          (x): x is ValidationCritere => x !== null,
        ),
      );
    expect(etatCritere(c, r('oui', 'oui'), ecrans, sansAuto, AUJOURDHUI)).toBe('declare');
    expect(etatCritere(c, r('oui', 'non'), ecrans, sansAuto, AUJOURDHUI)).toBe('non');
    expect(etatCritere(c, r('oui', null), ecrans, sansAuto, AUJOURDHUI)).toBe('non-evalue');
    expect(etatCritere(c, r('na', 'na'), ecrans, sansAuto, AUJOURDHUI)).toBe('na');
    expect(etatCritere(c, r('oui', 'na'), ecrans, sansAuto, AUJOURDHUI)).toBe('declare');
    expect(etatCritere(c, r('oui', 'oui'), [], sansAuto, AUJOURDHUI)).toBe('non-evalue');
  });
});

describe('scores', () => {
  it('chaque critère manuel pèse autant : un critère d’une petite famille ne vaut pas 106 critères RGAA', () => {
    const criteres = [
      ...Array.from({ length: 9 }, (_, i) => manuel(`r${i}`, 'rgaa', 'accessibilite')),
      manuel('o', 'charte-orange', 'accessibilite'),
    ];
    const acc = bilanQualite([rep('o', 'oui')], sansAuto, AUJOURDHUI, criteres).domaines.find((d) => d.domaine === 'accessibilite')!;
    expect(acc.score).toBe(10);
  });
  it('domaine : moyenne des contrôles automatiques et des critères manuels ; les critères prouvés par les tests ne comptent pas deux fois', () => {
    const criteres = [
      manuel('a', 'rgesn', 'sobriete'),
      manuel('b', 'rgesn', 'sobriete'),
      manuel('c', 'rgesn', 'sobriete'),
      critere('rgesn-6.1')!,
    ];
    const auto: ContexteAuto = {
      rapport: rapportAvec([ctrl('dom', 'ok'), ctrl('requetes', 'ok'), ctrl('poids', 'ameliorer')]),
      prouvant: true,
    };
    const b = bilanQualite([rep('a', 'oui'), rep('b', 'na'), rep('c', 'non')], auto, AUJOURDHUI, criteres);
    const fam = b.familles.find((f) => f.famille === 'rgesn')!;
    expect(fam.applicables).toBe(2);
    expect(fam.declare).toBe(50);
    expect(fam.etats.echec).toBe(1);
    const sob = b.domaines.find((d) => d.domaine === 'sobriete')!;
    // Auto : (1 + 1 + ½) / 3 = 83,3 % prouvé ; manuel : 1 / 2 = 50 % déclaré ; moyenne des deux sources.
    expect(sob.sources).toBe(2);
    expect(sob.prouve).toBeCloseTo(41.7, 1);
    expect(sob.declare).toBe(25);
  });
  it('contrôles automatiques : vérifiés = prouvés, détectés ou renseignés = non prouvés, estimations = 0, rapport périmé = non prouvé', () => {
    const controles = [ctrl('a', 'ok'), ctrl('b', 'ok', 'heuristique'), ctrl('c', 'ameliorer', 'indicatif'), ctrl('d', 'ok', 'declaratif')];
    const sob = (prouvant: boolean) =>
      bilanQualite([], { rapport: rapportAvec(controles), prouvant }, AUJOURDHUI, []).domaines.find((d) => d.domaine === 'sobriete')!;
    expect(sob(true)).toMatchObject({ prouve: 25, nonProuve: 50, score: 75 });
    expect(sob(false)).toMatchObject({ prouve: 0, nonProuve: 75 });
  });
  it('score global = moyenne des 8 domaines : un domaine non évalué compte 0, les « Non applicable » ne l’en font pas sortir', () => {
    const criteres = [manuel('a', 'rgpd', 'rgpd'), manuel('s1', 'exploitation', 'securite')];
    const b = bilanQualite([rep('a', 'oui'), rep('s1', 'na')], sansAuto, AUJOURDHUI, criteres);
    expect(b.domaines.filter((d) => d.sources > 0)).toHaveLength(1);
    expect(b.score).toBe(12.5);
    expect(b.partNonApplicable).toBe(50);
    expect(b.beaucoupNonApplicable).toBe(true);
  });
  it('alerte « surtout déclaratif » : part déclarée rapportée au score, au-delà de 30 %', () => {
    const criteres = [manuel('a', 'rgpd', 'rgpd'), manuel('b', 'rgpd', 'rgpd')];
    const auto: ContexteAuto = { rapport: rapportAvec([ctrl('x', 'ok')], 'securite'), prouvant: true };
    // Sécurité 100 % prouvé, RGPD 50 % déclaré : un tiers du score est déclaré.
    const b = bilanQualite([rep('a', 'oui'), rep('b', 'non')], auto, AUJOURDHUI, criteres);
    expect(b.declare / b.score).toBeCloseTo(1 / 3, 2);
    expect(b.surtoutDeclaratif).toBe(true);
    expect(bilanQualite([], auto, AUJOURDHUI, []).surtoutDeclaratif).toBe(false);
  });
  it('phrase du score en entiers qui s’additionnent', () => {
    expect(phraseScore({ score: 93, prouve: 82.5, declare: 10.5, nonProuve: 0 })).toBe('93 %, dont 83 % prouvés et 10 % déclarés');
    expect(phraseScore({ score: 60, prouve: 40, declare: 10, nonProuve: 10 })).toBe(
      '60 %, dont 40 % prouvés, 10 % déclarés et 10 % non prouvés',
    );
  });
  it('le contrôle automatique « audit-rgaa » est remplacé par la grille', () => {
    const r = rapportAvec([ctrl('audit-rgaa', 'ok', 'declaratif'), ctrl('wcag', 'ok')], 'accessibilite');
    const acc = bilanQualite([], { rapport: r, prouvant: true }, AUJOURDHUI, []).domaines.find((d) => d.domaine === 'accessibilite')!;
    expect(acc.prouve).toBe(100);
  });
  it('taux RGAA : conformes / (conformes + non conformes), provisoire tant que des critères restent à tester', () => {
    expect(tauxRgaa(['declare', 'declare', 'non', 'na', 'non-evalue', 'expire'])).toEqual({
      conformes: 2,
      nonConformes: 1,
      nonApplicables: 1,
      aTester: 2,
      taux: 66.7,
    });
    expect(tauxRgaa(['na']).taux).toBeNull();
  });
  it('sans aucune réponse, le bilan complet reste à 0 % déclaré et aucune famille n’est à 100 %', () => {
    const b = bilanQualite([], sansAuto, AUJOURDHUI);
    expect(b.declare).toBe(0);
    expect(b.rgaa.aTester).toBe(106);
    expect(b.familles.every((f) => f.score === 0)).toBe(true);
  });
});

describe('échantillon, audit externe et vocabulaire', () => {
  const enr: EnregistrementQualite[] = [
    { id: 'ECH-001', type: 'echantillon', ecrans: [{ id: 'a', nom: 'Accueil' }], par: 'x', le: '2026-11-01' },
    { id: 'ECH-002', type: 'echantillon', ecrans: [{ id: 'b', nom: 'Liste' }], par: 'x', le: '2026-10-01' },
  ];
  it('prend le dernier échantillon enregistré', () => {
    expect(echantillonCourant(enr)).toEqual([{ id: 'b', nom: 'Liste' }]);
    expect(echantillonCourant([])).toEqual([]);
  });
  it('« conforme » n’apparaît jamais sans audit externe ; un audit futur ou de plus de 3 ans ne compte pas', () => {
    expect(qualificatif(null)).toBe('Auto-évaluation (aucun audit externe valable)');
    expect(qualificatif(null)).not.toMatch(/conforme/i);
    const audit: AuditExterne = {
      id: 'AUD-001',
      type: 'audit-externe',
      referentiel: 'RGAA 4.1.2',
      organisme: 'Auditeur fictif',
      date: '2026-11-15',
      taux: 87.5,
      lien: 'https://exemple.test/rapport',
      par: 'x',
      le: '2026-11-16',
    };
    expect(dernierAuditExterne([audit], AUJOURDHUI)).toBe(audit);
    expect(qualificatif(audit)).toContain('87.5 %');
    expect(dernierAuditExterne([{ ...audit, date: '2099-01-01' }], AUJOURDHUI)).toBeNull();
    expect(dernierAuditExterne([{ ...audit, date: '2023-12-03' }], AUJOURDHUI)).toBeNull();
  });
});

describe('droit de valider', () => {
  it('même règle que le serveur : administrateur ou rôle global « qualite », compte actif', () => {
    expect(peutValiderQualite({ actif: true, roles: { '*': 'admin' } })).toBe(true);
    expect(peutValiderQualite({ actif: true, roles: { '*': 'qualite', ALPHA: 'lecteur' } })).toBe(true);
    expect(peutValiderQualite({ actif: true, roles: { ALPHA: 'qualite' } })).toBe(false);
    expect(peutValiderQualite({ actif: true, roles: { '*': 'contributeur' } })).toBe(false);
    expect(peutValiderQualite({ actif: false, roles: { '*': 'admin' } })).toBe(false);
    expect(peutValiderQualite(null)).toBe(false);
  });
});
