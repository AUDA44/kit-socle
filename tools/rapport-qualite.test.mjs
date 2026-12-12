// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collecter,
  construireRapport,
  controleAuditRgaa,
  DOMAINES,
  integrer,
  RAPPORT,
  RAPPORT_INTEGRE,
  scoreDomaine,
} from './rapport-qualite.mjs';
import { auditRgaaInitial, bilanRgaa, lireReferentielRgaa } from './conformite.mjs';
import { ETAPES_CHECK_ALL } from './etapes.mjs';

const CONFORMITE = {
  donneesPersonnelles: { personnes: 'Agents', finalite: 'Suivi', baseLegale: 'à confirmer', categories: ['identité'] },
  contacts: { responsableTraitement: 'à confirmer', dpo: 'dpo@exemple.test', referentAccessibilite: 'r@exemple.test' },
  conservation: { journalMois: 24 },
};

const entrees = (surcharge = {}) => ({
  date: '2026-11-20T10:00:00.000Z',
  commit: 'abc1234',
  modifsNonCommitees: false,
  application: 'Contrats',
  variante: 'V1',
  pkg: { budget: { fichierMo: 4.5 }, sobriete: { mode: 'standard', domMax: 1000, requetesMax: 10, poidsMo: 1 } },
  conformite: CONFORMITE,
  sobriete: {
    ecrans: [
      { route: '#/', dom: 300, requetes: 1, poidsKo: 3860, ajoutKo: 0 },
      { route: '#/admin', dom: 850, requetes: 1, poidsKo: 3860, ajoutKo: 0 },
    ],
  },
  accessibilite: [{ nom: 'ecrans', ecrans: 9, violations: [{ route: '#/', id: 'region', impact: 'moderate', elements: 2 }] }],
  couverture: 94,
  mutation: null,
  audit: { high: 0, critical: 0, moderate: 1 },
  csp: true,
  testsDroits: 3,
  testsPurge: 1,
  testsE2e: 26,
  relectures: 0,
  precedent: null,
  ...surcharge,
});

const controle = (rapport, domaine, id) => rapport.domaines.find((d) => d.id === domaine).controles.find((c) => c.id === id);

describe('rapport qualité', () => {
  it('v21 : aucun « conforme » sans preuve, chaque contrôle cite sa référence', () => {
    const sans = construireRapport(entrees());
    for (const id of ['secrets']) expect(controle(sans, 'securite', id).statut).toBe('ameliorer');
    expect(controle(sans, 'code', 'typage').statut).toBe('ameliorer');
    expect(controle(sans, 'code', 'frontieres').statut).toBe('ameliorer');
    expect(controle(sans, 'robustesse', 'tracabilite').statut).toBe('ameliorer');
    expect(controle(sans, 'dependances', 'skills').statut).toBe('ameliorer');
    expect(controle(sans, 'accessibilite', 'clavier').statut).toBe('ameliorer');
    const avec = construireRapport(
      entrees({
        etapes: new Set(ETAPES_CHECK_ALL),
        clavier: { ecrans: 9, focusVerifies: 120, problemes: [] },
        versions: { inexactes: [], verrou: true, verrouCoherent: true },
      }),
    );
    for (const [d, id] of [
      ['securite', 'secrets'],
      ['code', 'typage'],
      ['code', 'frontieres'],
      ['robustesse', 'tracabilite'],
      ['dependances', 'skills'],
      ['dependances', 'versions'],
      ['accessibilite', 'clavier'],
    ])
      expect(controle(avec, d, id).statut, `${d}/${id}`).toBe('ok');
    const probleme = construireRapport(entrees({ clavier: { ecrans: 9, focusVerifies: 3, problemes: ['#/ · focus invisible'] } }));
    expect(controle(probleme, 'accessibilite', 'clavier').statut).toBe('nonconforme');
    // Téléphone et tablette (v24.2) : reports/mobile.json.
    expect(controle(sans, 'accessibilite', 'mobile').statut).toBe('ameliorer');
    const mesure = (largeurPage, textes = [], cibles = []) => ({ largeurPage, largeurFenetre: 320, textes, cibles });
    const mobile = (ecrans) =>
      construireRapport(
        entrees({
          mobile: {
            formats: {
              telephone: { largeur: 320, ecrans },
              'tablette-portrait': { largeur: 768, ecrans: [] },
              'tablette-paysage': { largeur: 1024, ecrans: [] },
            },
          },
        }),
      );
    expect(controle(mobile([{ route: '#/', mesure: mesure(320) }]), 'accessibilite', 'mobile').statut).toBe('ok');
    expect(controle(mobile([]), 'accessibilite', 'mobile').nom).toBe('Téléphone et tablette (320, 768, 1024 px)');
    const incomplet = construireRapport(entrees({ mobile: { formats: { telephone: { largeur: 320, ecrans: [] } } } }));
    expect(controle(incomplet, 'accessibilite', 'mobile').statut).toBe('ameliorer');
    expect(controle(incomplet, 'accessibilite', 'mobile').detail).toMatch(/non mesuré\(s\) : tablette-portrait, tablette-paysage/);
    expect(controle(mobile([{ route: '#/', mesure: mesure(320, [], ['bouton : 13 × 13 px']) }]), 'accessibilite', 'mobile').statut).toBe(
      'ameliorer',
    );
    const deborde = controle(mobile([{ route: '#/a', mesure: mesure(408) }]), 'accessibilite', 'mobile');
    expect(deborde.statut).toBe('nonconforme');
    expect(deborde.detail).toMatch(/320 px · #\/a défile horizontalement/);
    const versions = construireRapport(entrees({ versions: { inexactes: ['react@^18.0.0'], verrou: true, verrouCoherent: false } }));
    expect(controle(versions, 'dependances', 'versions').statut).toBe('ameliorer');
    expect(controle(versions, 'dependances', 'versions').detail).toMatch(/react@\^18/);
    const requetes = construireRapport(entrees({ sobriete: { ecrans: [{ route: '#/', dom: 10, requetes: 12, poidsKo: 1, ajoutKo: 0 }] } }));
    expect(controle(requetes, 'sobriete', 'requetes').statut).toBe('nonconforme');
    for (const d of avec.domaines) for (const x of d.controles) expect(x.reference, x.id).toBeTruthy();
  });

  it('produit les 8 domaines dans l’ordre, au format 1', () => {
    const r = construireRapport(entrees());
    expect(r.format).toBe(1);
    expect(r.domaines.map((d) => d.id)).toEqual(DOMAINES);
    for (const d of r.domaines)
      for (const c of d.controles) {
        expect(['ok', 'ameliorer', 'nonconforme']).toContain(c.statut);
        expect(['verifie', 'heuristique', 'declaratif', 'indicatif']).toContain(c.fiabilite);
        if (c.statut === 'ok') expect(c.preconisation).toBeNull();
        else expect(c.preconisation).toBeTruthy();
      }
  });

  it('traduit les mesures en statuts', () => {
    const r = construireRapport(entrees());
    expect(controle(r, 'rgpd', 'base-legale').statut).toBe('nonconforme');
    expect(controle(r, 'sobriete', 'dom').statut).toBe('ameliorer');
    expect(controle(r, 'sobriete', 'dom').ou).toBe('#/admin');
    expect(controle(r, 'sobriete', 'poids').statut).toBe('ok');
    expect(controle(r, 'accessibilite', 'mineures').detail).toContain('region');
    expect(controle(r, 'dependances', 'moderees').statut).toBe('ameliorer');
    expect(controle(r, 'securite', 'acces-fichiers').statut).toBe('ameliorer');
    expect(controle(r, 'robustesse', 'couverture').statut).toBe('ok');
    expect(controle(r, 'robustesse', 'mutation').fiabilite).toBe('indicatif');
    expect(r.sobriete).toEqual({ poidsOuvertureOctets: 3860 * 1024, ajoutMaxOctets: 0, ecrans: 2 });
  });

  it('sans CSP ni mesures : non conforme ou indicatif, jamais « ok » par défaut', () => {
    const r = construireRapport(
      entrees({ csp: false, sobriete: null, accessibilite: [], audit: null, couverture: null, conformite: null }),
    );
    expect(controle(r, 'securite', 'csp').statut).toBe('nonconforme');
    expect(controle(r, 'securite', 'audit').fiabilite).toBe('indicatif');
    expect(controle(r, 'rgpd', 'registre').statut).toBe('nonconforme');
    expect(controle(r, 'sobriete', 'dom').fiabilite).toBe('indicatif');
    expect(controle(r, 'accessibilite', 'wcag').statut).toBe('ameliorer');
    expect(r.sobriete).toBeNull();
  });

  it('V2 : tests du serveur ; V3 : tests SQL hors du contrôle, donc déclaratif', () => {
    expect(controle(construireRapport(entrees({ variante: 'V2', testsServeur: 4 })), 'securite', 'acces-fichiers').statut).toBe('ok');
    expect(controle(construireRapport(entrees({ variante: 'V2', testsServeur: 0 })), 'securite', 'acces-fichiers').statut).toBe(
      'ameliorer',
    );
    const v3 = controle(construireRapport(entrees({ variante: 'V3' })), 'securite', 'acces-fichiers');
    expect([v3.statut, v3.fiabilite]).toEqual(['ameliorer', 'declaratif']);
  });

  it('erreurs graves d’accessibilité : non conforme ; doublons entre thèmes comptés une fois', () => {
    const v = { route: '#/', id: 'color-contrast', impact: 'serious', elements: 1 };
    const r = construireRapport(
      entrees({
        accessibilite: [
          { nom: 'a', ecrans: 1, violations: [v, { ...v, impact: 'minor', id: 'region' }] },
          { nom: 'b', ecrans: 1, violations: [v] },
        ],
      }),
    );
    expect(controle(r, 'accessibilite', 'wcag').statut).toBe('nonconforme');
    expect(controle(r, 'accessibilite', 'wcag').detail).toMatch(/^1 erreur/);
    expect(controle(r, 'accessibilite', 'mineures').detail).toMatch(/^1 écart/);
  });

  it('hors de check:lot (origine manuelle) : plus aucune mesure « vérifiée »', () => {
    const r = construireRapport(entrees({ origine: 'manuel' }));
    expect(r.origine).toBe('manuel');
    expect(r.domaines.flatMap((d) => d.controles).some((x) => x.fiabilite === 'verifie')).toBe(false);
    expect(construireRapport(entrees()).origine).toBe('check:lot');
  });

  it('garde les scores du rapport précédent pour la tendance', () => {
    const premier = construireRapport(entrees());
    const second = construireRapport(entrees({ precedent: premier, commit: 'def5678' }));
    expect(second.precedent.commit).toBe('abc1234');
    expect(second.precedent.scores.securite).toBe(scoreDomaine(premier.domaines[0]));
  });

  it('tests de droits : fichier nommé d’après les droits, ou titre de test qui en parle ; modules admin et qualité ignorés', () => {
    const racine = mkdtempSync(join(tmpdir(), 'rq-droits-'));
    const ecrire = (chemin, texte) => {
      mkdirSync(join(racine, chemin, '..'), { recursive: true });
      writeFileSync(join(racine, chemin), texte);
    };
    ecrire('package.json', JSON.stringify({ name: 'essai', version: '0.0.0' }));
    ecrire('src/modules/ventes/permissions.test.ts', "it('ok', () => {});");
    ecrire('src/modules/ventes/domain/regles.test.ts', "describe('matrice des droits par rôle', () => {});");
    ecrire('src/modules/ventes/domain/calculs.test.ts', "it('arrondit au centime', () => {});");
    ecrire('src/modules/admin/droits.test.ts', "it('droits du socle', () => {});");
    expect(collecter(racine, { audit: false }).testsDroits).toBe(2);
  });

  it('score : ok = 1, à améliorer = ½, non conforme = 0', () => {
    const d = { controles: [{ statut: 'ok' }, { statut: 'ameliorer' }, { statut: 'nonconforme' }, { statut: 'ok' }] };
    expect(scoreDomaine(d)).toBe(63);
    expect(scoreDomaine({ controles: [] })).toBe(100);
  });

  it('collecte depuis un projet et intègre le rapport seulement si le module est installé', () => {
    const racine = mkdtempSync(join(tmpdir(), 'qualite-'));
    writeFileSync(join(racine, 'package.json'), JSON.stringify({ name: 'contrats', variante: 'v1', appFile: 'App.html' }));
    mkdirSync(join(racine, 'dist'));
    writeFileSync(join(racine, 'dist', 'App.html'), '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">');
    mkdirSync(join(racine, 'reports', 'accessibilite'), { recursive: true });
    writeFileSync(join(racine, 'reports', 'accessibilite', 'a.json'), JSON.stringify({ nom: 'a', ecrans: 3, violations: [] }));
    const e = collecter(racine, { audit: false });
    expect(e.csp).toBe(true);
    expect(e.variante).toBe('V1');
    expect(e.accessibilite).toHaveLength(1);
    expect(integrer(racine)).toBe('absent');
    mkdirSync(join(racine, 'src', 'modules', 'qualite'), { recursive: true });
    expect(integrer(racine)).toBe('vide');
    mkdirSync(join(racine, 'reports'), { recursive: true });
    writeFileSync(join(racine, RAPPORT), JSON.stringify(construireRapport(e)));
    expect(integrer(racine)).toBe('integre');
    const integre = JSON.parse(readFileSync(join(racine, RAPPORT_INTEGRE), 'utf8'));
    expect(integre.format).toBe(1);
    expect(typeof integre.versionLivree).toBe('string');
  });

  // Pages piégées (v15) : cas où un contrôle naïf conclurait à tort « sans écart » ou « non conforme ».
  describe('pièges', () => {
    const ref = lireReferentielRgaa('.');
    const audit = (f) => {
      const a = auditRgaaInitial(ref);
      Object.keys(a.criteres).forEach((n, i) => (a.criteres[n].statut = f(i)));
      return bilanRgaa(a, ref);
    };

    it('1. failles critiques remontées par npm audit en erreur : non conforme, vérifié', () => {
      const x = controle(construireRapport(entrees({ audit: { high: 0, critical: 2, moderate: 0 } })), 'securite', 'audit');
      expect([x.statut, x.fiabilite]).toEqual(['nonconforme', 'verifie']);
    });

    it('2. « droits de mutation » ou « droits d’auteur » ne sont pas des tests de droits d’accès', () => {
      const racine = mkdtempSync(join(tmpdir(), 'rq-piege-droits-'));
      mkdirSync(join(racine, 'src', 'modules', 'actes', 'domain'), { recursive: true });
      writeFileSync(join(racine, 'package.json'), JSON.stringify({ name: 'actes' }));
      writeFileSync(join(racine, 'src/modules/actes/domain/frais.test.ts'), "it('calcule les droits de mutation', () => {});");
      writeFileSync(join(racine, 'src/modules/actes/domain/textes.test.ts'), "describe('droits d’auteur des modèles', () => {});");
      expect(collecter(racine, { audit: false }).testsDroits).toBe(0);
      // Noms de fichiers neutres : seul le titre du test compte (formes finissant par « é », féminin, « du »).
      const titres = [
        'accès refusé au lecteur',
        'action non autorisé',
        'suppression interdite',
        'droits du lecteur',
        'droits insuffisants',
        'droits des gestionnaires sur les actes',
      ];
      titres.forEach((t, i) => writeFileSync(join(racine, `src/modules/actes/domain/regle${i}.test.ts`), `it('${t}', () => {});`));
      expect(collecter(racine, { audit: false }).testsDroits).toBe(titres.length);
    });

    it('3. aucun test de droits : à améliorer, jamais « sans écart » ; détection heuristique', () => {
      const x = controle(construireRapport(entrees({ testsDroits: 0 })), 'securite', 'droits');
      expect([x.statut, x.fiabilite]).toEqual(['ameliorer', 'heuristique']);
    });

    it('4. écarts mineurs seulement : WCAG sans écart, mineurs à améliorer', () => {
      const r = construireRapport(
        entrees({ accessibilite: [{ nom: 'a', ecrans: 4, violations: [{ route: '#/', id: 'region', impact: 'minor', elements: 1 }] }] }),
      );
      expect(controle(r, 'accessibilite', 'wcag').statut).toBe('ok');
      expect(controle(r, 'accessibilite', 'mineures').statut).toBe('ameliorer');
    });

    it('5. application antérieure à la v15 (pas de référentiel) : contrôle RGAA historique, rapport sans bilan', () => {
      const r = construireRapport(entrees({ rgaa: undefined }));
      expect(controle(r, 'accessibilite', 'audit-rgaa').nom).toBe('Audit RGAA humain');
      expect(r.rgaa).toBeNull();
    });

    it('6. audit RGAA non commencé : à améliorer, déclaratif, jamais « sans écart »', () => {
      const x = controleAuditRgaa(audit(() => 'a-tester'));
      expect([x.statut, x.fiabilite]).toEqual(['ameliorer', 'declaratif']);
      expect(x.detail).toMatch(/0 critère évalué sur 106/);
    });

    it('7. audit RGAA en cours avec une non-conformité : non conforme dès maintenant', () => {
      const x = controleAuditRgaa(audit((i) => (i === 0 ? 'non-conforme' : i < 30 ? 'conforme' : 'a-tester')));
      expect(x.statut).toBe('nonconforme');
      expect(x.detail).toMatch(/30 critère\(s\) évalué\(s\) sur 106/);
    });

    it('8. audit RGAA terminé : sans écart seulement à 100 % ; partiel à améliorer ; moins de 50 % non conforme', () => {
      expect(controleAuditRgaa(audit((i) => (i < 20 ? 'non-applicable' : 'conforme'))).statut).toBe('ok');
      expect(controleAuditRgaa(audit((i) => (i < 10 ? 'non-conforme' : 'conforme'))).statut).toBe('ameliorer');
      expect(controleAuditRgaa(audit((i) => (i < 80 ? 'non-conforme' : 'conforme'))).statut).toBe('nonconforme');
    });

    it('9. rapport lancé à la main : le RGAA reste déclaratif, les mesures ne sont plus vérifiées, le bilan est conservé', () => {
      const b = audit((i) => (i < 5 ? 'conforme' : 'a-tester'));
      const r = construireRapport(entrees({ origine: 'manuel', rgaa: b }));
      expect(controle(r, 'accessibilite', 'audit-rgaa').fiabilite).toBe('declaratif');
      expect(controle(r, 'securite', 'csp').fiabilite).toBe('indicatif');
      expect(r.rgaa).toEqual(b);
    });

    it('10. projet réel : RGAA-AUDIT.json absent ou illisible lu comme « à tester », sans planter', () => {
      const racine = mkdtempSync(join(tmpdir(), 'rq-piege-rgaa-'));
      mkdirSync(join(racine, 'config'), { recursive: true });
      mkdirSync(join(racine, 'docs', 'conformite'), { recursive: true });
      writeFileSync(join(racine, 'package.json'), JSON.stringify({ name: 'essai' }));
      writeFileSync(join(racine, 'config', 'rgaa-4.1.2.json'), readFileSync('config/rgaa-4.1.2.json', 'utf8'));
      expect(collecter(racine, { audit: false }).rgaa).toMatchObject({ total: 106, aTester: 106 });
      writeFileSync(join(racine, 'docs', 'conformite', 'RGAA-AUDIT.json'), '{ pas du json');
      expect(collecter(racine, { audit: false }).rgaa).toMatchObject({ total: 106, aTester: 106 });
      writeFileSync(join(racine, 'docs', 'conformite', 'RGAA-AUDIT.json'), JSON.stringify({ criteres: { 1.1: { statut: 'conforme' } } }));
      expect(collecter(racine, { audit: false }).rgaa).toMatchObject({ conformes: 1, aTester: 105, taux: 100 });
    });
  });
});
