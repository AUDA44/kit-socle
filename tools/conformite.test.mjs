// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  champsAConfirmer,
  documents,
  erreursConfig,
  erreursDefautsSobres,
  erreursSobriete,
  ficheRse,
  lireMesures,
  modeSobreDuCode,
  registre,
  repartitionTaches,
  SOBRIETE_DEFAUT,
  auditRgaaInitial,
  bilanRgaa,
  criteresRgaa,
  declaration,
  erreursAuditRgaa,
  fusionnerAuditRgaa,
  grille,
  lireReferentielRgaa,
} from './conformite.mjs';

const CONFIG = {
  version: 1,
  donneesPersonnelles: {
    personnes: 'collaborateurs',
    categories: ['Identité', 'Journal des actions'],
    finalite: 'Suivi des contrats',
    baseLegale: 'Intérêt légitime',
    donneesSensibles: false,
  },
  conservation: { journalMois: 24, comptesInactifsMois: 12 },
  contacts: { responsableTraitement: 'Direction X', dpo: 'dpo@exemple.fr', referentAccessibilite: 'a11y@exemple.fr' },
};
const CONTEXTE = { variante: 'V1', application: 'Contrats', budgetMo: 3.5 };

describe('documents de conformité', () => {
  it('configuration valide : aucune erreur, rien à confirmer', () => {
    expect(erreursConfig(CONFIG)).toEqual([]);
    expect(champsAConfirmer(CONFIG)).toEqual([]);
  });

  it('erreurs de structure lisibles', () => {
    expect(erreursConfig({ ...CONFIG, version: 2 })).toContain('version : 1 attendu');
    expect(erreursConfig({ ...CONFIG, conservation: { journalMois: 0, comptesInactifsMois: 12 } })).toEqual([
      'conservation.journalMois : nombre entier de mois entre 1 et 120',
    ]);
    expect(erreursConfig({ ...CONFIG, donneesPersonnelles: { ...CONFIG.donneesPersonnelles, personnes: 'tous' } })[0]).toMatch(/personnes/);
    expect(erreursConfig(null)).toEqual(['racine : objet attendu']);
  });

  it('valeurs « à confirmer » repérées, quelle que soit la casse', () => {
    const c = {
      ...CONFIG,
      contacts: { ...CONFIG.contacts, dpo: 'À confirmer' },
      donneesPersonnelles: { ...CONFIG.donneesPersonnelles, categories: ['x (à confirmer)'] },
    };
    expect(champsAConfirmer(c)).toEqual(['contacts.dpo', 'donneesPersonnelles.categories[0]']);
  });

  it('quatre documents déterministes, reprenant la configuration et la variante', () => {
    const a = documents(CONFIG, CONTEXTE);
    expect(Object.keys(a)).toEqual([
      'docs/conformite/REGISTRE-RGPD.md',
      'docs/conformite/DECLARATION-ACCESSIBILITE.md',
      'docs/conformite/GRILLE-RGAA.md',
      'docs/conformite/RGESN.md',
    ]);
    expect(documents(CONFIG, CONTEXTE)).toEqual(a);
    const r = a['docs/conformite/REGISTRE-RGPD.md'];
    expect(r).toContain('| Finalité | Suivi des contrats |');
    expect(r).toContain('24 mois');
    expect(r).toContain('Dossier partagé');
    expect(a['docs/conformite/DECLARATION-ACCESSIBILITE.md']).toContain('a11y@exemple.fr');
    expect(a['docs/conformite/RGESN.md']).toContain('3.5 Mo');
    expect(documents(CONFIG, { ...CONTEXTE, variante: 'V3' })['docs/conformite/REGISTRE-RGPD.md']).toContain('Supabase');
  });

  it('données sensibles : AIPD obligatoire ; aucune donnée personnelle : fiche réduite', () => {
    const sensibles = { ...CONFIG, donneesPersonnelles: { ...CONFIG.donneesPersonnelles, donneesSensibles: true } };
    expect(registre(sensibles, 'V1', 'X')).toMatch(/AIPD\) obligatoire/);
    const aucune = { ...CONFIG, donneesPersonnelles: { ...CONFIG.donneesPersonnelles, personnes: 'aucune' } };
    expect(registre(aucune, 'V1', 'X')).toContain('ne traite aucune donnée personnelle');
  });

  it('une barre verticale dans une valeur ne casse pas le tableau', () => {
    const c = { ...CONFIG, donneesPersonnelles: { ...CONFIG.donneesPersonnelles, finalite: 'A | B' } };
    expect(registre(c, 'V1', 'X')).toContain('| Finalité | A \\| B |');
  });
});

describe('services externes (champ facultatif servicesExternes, v24.8)', () => {
  const IA = {
    nom: 'Fournisseur IA (api.exemple.com)',
    role: 'Sous-traitant : rédaction assistée',
    donnees: 'Demande anonymisée affichée avant l’envoi',
    condition: 'Seulement si l’administrateur active la fonction, sur action de l’utilisateur',
    transfert: 'Possible hors de l’Union européenne (à confirmer par la DSI et le DPO)',
    garanties: 'Contrat de sous-traitance à valider',
  };
  const AVEC = { ...CONFIG, servicesExternes: [IA] };
  const taches = { constructeur: 1, expert: 0, nonRenseigne: 0, modele: 'optimisé', nomConstructeur: 'S', nomExpert: 'O' };

  it('champ absent ou liste vide : documents strictement identiques à l’absence de services', () => {
    for (const variante of ['V1', 'V2', 'V3']) {
      const ctx = { ...CONTEXTE, variante };
      expect(documents({ ...CONFIG, servicesExternes: [] }, ctx)).toEqual(documents(CONFIG, ctx));
      expect(ficheRse({ ...CONFIG, servicesExternes: [] }, { ...ctx, taches, mesures: null })).toEqual(
        ficheRse(CONFIG, { ...ctx, taches, mesures: null }),
      );
    }
    const r = registre(CONFIG, 'V1', 'X');
    expect(r).toContain('aucun serveur, aucun service externe');
    expect(r).toContain('| Transferts hors de l’Union européenne | Aucun : les données restent sur le réseau de l’entreprise. |');
    expect(r).not.toContain('Services externes et sous-traitants');
  });

  it('champ renseigné : destinataires, hébergement, transferts, mesures et tableau des services ; plus « aucun service externe »', () => {
    expect(erreursConfig(AVEC)).toEqual([]);
    const r = registre(AVEC, 'V1', 'X');
    expect(r).not.toContain('aucun service externe');
    expect(r).not.toContain('Aucun service tiers');
    expect(r).not.toMatch(/\| Transferts hors de l’Union européenne \| Aucun : /);
    expect(r).toMatch(/\| Destinataires \| [^\n]*Fournisseur IA \(api\.exemple\.com\) \(Sous-traitant : rédaction assistée ; Seulement si/);
    expect(r).toMatch(
      /\| Transferts hors de l’Union européenne \| Données de l’application : aucun[^\n]*Fournisseur IA[^\n]*Possible hors de l’Union européenne/,
    );
    expect(r).toContain('## Services externes et sous-traitants');
    expect(r).toContain(`| ${IA.nom} | ${IA.role} | ${IA.donnees} | ${IA.condition} | ${IA.transfert} | ${IA.garanties} |`);
    expect(r).toContain(
      '- Aucun traceur ; connexions limitées par la politique de sécurité du contenu (CSP) aux seuls services externes déclarés ci-dessus (Fournisseur IA (api.exemple.com))',
    );
    const fiche = ficheRse(AVEC, { ...CONTEXTE, taches, mesures: null });
    expect(fiche).not.toContain('aucun service externe');
    expect(fiche).toMatch(/\| Hébergement \| V1 \| [^\n]*Transferts : Données de l’application[^\n]*Fournisseur IA[^\n]*Possible hors/);
    const rgesn = documents(AVEC, CONTEXTE)['docs/conformite/RGESN.md'];
    expect(rgesn).not.toContain('Aucune requête vers un service tiers');
    expect(rgesn).toContain('aux services externes déclarés au registre (Fournisseur IA (api.exemple.com))');
    expect(registre(AVEC, 'V3', 'X')).toContain('à Supabase, à l’hébergeur du site et aux seuls services externes');
    expect(registre(AVEC, 'V2', 'X')).toContain('Données de l’application : aucun, elles restent sur le serveur interne.');
  });

  it('structure contrôlée et « à confirmer » repéré dans chaque champ', () => {
    expect(erreursConfig({ ...CONFIG, servicesExternes: 'IA' })).toEqual(['servicesExternes : liste attendue (champ facultatif)']);
    expect(erreursConfig({ ...CONFIG, servicesExternes: [null] })).toEqual(['servicesExternes[0] : objet attendu']);
    expect(erreursConfig({ ...CONFIG, servicesExternes: [{ ...IA, transfert: ' ', garanties: undefined }] })).toEqual([
      'servicesExternes[0].transfert : texte obligatoire',
      'servicesExternes[0].garanties : texte obligatoire',
    ]);
    expect(champsAConfirmer(AVEC)).toEqual(['servicesExternes[0].transfert']);
  });

  it('une barre verticale dans un service ne casse pas le tableau', () => {
    expect(registre({ ...CONFIG, servicesExternes: [{ ...IA, nom: 'A | B' }] }, 'V1', 'X')).toContain('| A \\| B |');
  });

  it('un nom avec saut de ligne ou balise n’ajoute ni titre ni HTML ; sans donnée personnelle, les services restent au registre', () => {
    const r = registre({ ...CONFIG, servicesExternes: [{ ...IA, nom: 'A\n## Titre <img src=x>' }] }, 'V1', 'X');
    expect(r).not.toMatch(/^## Titre/m);
    expect(r).not.toContain('<img');
    const sans = { ...AVEC, donneesPersonnelles: { ...CONFIG.donneesPersonnelles, personnes: 'aucune' } };
    expect(registre(sans, 'V1', 'X')).toContain('## Services externes et sous-traitants');
  });
});

describe('sobriété (D7) et fiche RSE', () => {
  const projet = () => mkdtempSync(join(tmpdir(), 'rse-'));
  const ecrire = (racine, chemin, texte) => {
    mkdirSync(join(racine, chemin, '..'), { recursive: true });
    writeFileSync(join(racine, chemin), texte);
  };

  it('le champ « sobriete » doit être complet et d’accord avec MODE_SOBRE_PAR_DEFAUT', () => {
    expect(erreursSobriete(SOBRIETE_DEFAUT, false)).toEqual([]);
    expect(erreursSobriete({ ...SOBRIETE_DEFAUT, mode: 'sobre' }, true)).toEqual([]);
    expect(erreursSobriete({ ...SOBRIETE_DEFAUT, mode: 'sobre' }, false)[0]).toMatch(/choix D7 incohérent/);
    expect(erreursSobriete({ ...SOBRIETE_DEFAUT, domMax: 0 }, false)).toEqual(['sobriete.domMax : nombre positif']);
    expect(erreursSobriete({ ...SOBRIETE_DEFAUT, mode: 'eco' }, false)).toEqual(['sobriete.mode : « standard » ou « sobre »']);
    expect(erreursSobriete(undefined, false)[0]).toMatch(/absent : ajouter .*plan\/GARDE-FOUS\.md/);
    expect(erreursSobriete(SOBRIETE_DEFAUT, null)[0]).toMatch(/introuvable/);
  });

  it('lit MODE_SOBRE_PAR_DEFAUT dans le code', () => {
    const r = projet();
    expect(modeSobreDuCode(r)).toBeNull();
    ecrire(r, 'src/core/themes/sobriete.ts', 'export const MODE_SOBRE_PAR_DEFAUT: boolean = true;\n');
    expect(modeSobreDuCode(r)).toBe(true);
    ecrire(r, 'src/core/themes/sobriete.ts', 'export const MODE_SOBRE_PAR_DEFAUT = false;\n');
    expect(modeSobreDuCode(r)).toBe(false);
  });

  it('compte les tâches par exécutant et lit les modèles (catalogue, sinon ancienne décision D02)', () => {
    const r = projet();
    ecrire(r, 'plan/tasks/F01-a.md', '# F01\n\n**Exécutant** : Constructeur · **Raison** : —\n');
    ecrire(r, 'plan/tasks/F02-b.md', '# F02\n\n**Exécutant** : Expert · **Raison** : droits\n');
    ecrire(r, 'plan/tasks/F03-c.md', '# F03\n\nsans champ\n');
    expect(repartitionTaches(r)).toMatchObject({ constructeur: 1, expert: 1, nonRenseigne: 1, modele: 'non renseigné' });
    ecrire(r, 'docs/DECISIONS.md', '| D02 | Mode et modèle de construction | B ; modèle optimisé |\n');
    expect(repartitionTaches(r)).toMatchObject({ modele: 'optimisé', nomConstructeur: 'Sonnet', nomExpert: 'Opus' });
    ecrire(r, 'docs/DECISIONS.md', '| D02 | Mode et modèle de construction | A ; modèle full Opus |\n');
    expect(repartitionTaches(r)).toMatchObject({ modele: 'unique', nomConstructeur: 'Opus' });
    const catalogue = (constructeur) => ({
      modeles: {
        o: { nom: 'Claude Opus 5.5', niveau: 'eleve' },
        s: { nom: 'Claude Sonnet 5.5', niveau: 'moyen' },
      },
      selection: { constructeur, expert: 'o' },
    });
    ecrire(r, 'config/modeles.json', JSON.stringify(catalogue('s')));
    expect(repartitionTaches(r)).toMatchObject({ modele: 'optimisé', nomConstructeur: 'Claude Sonnet 5.5', nomExpert: 'Claude Opus 5.5' });
    ecrire(r, 'config/modeles.json', JSON.stringify(catalogue('o')));
    expect(repartitionTaches(r)).toMatchObject({ modele: 'unique', nomConstructeur: 'Claude Opus 5.5' });
  });

  it('fiche sans mesure : « à mesurer » ; avec mesures : tableau par écran et dépassements', () => {
    const taches = { constructeur: 3, expert: 1, nonRenseigne: 0, modele: 'optimisé', nomConstructeur: 'Sonnet', nomExpert: 'Opus' };
    const sans = ficheRse(CONFIG, { ...CONTEXTE, taches, mesures: null });
    expect(sans).toContain('# Fiche RSE — Contrats');
    expect(sans).toContain('à mesurer');
    expect(sans).toContain('Tâches fonctionnelles : 3 agent Constructeur (Sonnet), 1 agent Expert (Opus)');
    expect(ficheRse(CONFIG, { ...CONTEXTE, taches: { ...taches, modele: 'non renseigné' }, mesures: null })).toContain(
      'modèles à confirmer (npm run modeles)',
    );
    expect(sans).toContain('les accès au dossier partagé ne sont pas comptés');
    expect(sans).toContain('fiches détail) ne sont pas mesurés');
    expect(sans).toContain('licence non commerciale');
    const mesures = {
      date: '2026-11-20T08:00:00.000Z',
      ecrans: [
        { route: '#/', dom: 140, requetes: 1, poidsKo: 3855, ajoutKo: 0 },
        { route: '#/admin/annuaire', dom: 1200, requetes: 2, poidsKo: 3900, ajoutKo: 45 },
      ],
      depassements: ['#/admin/annuaire · DOM 1200 éléments (budget 1000)'],
    };
    const avec = ficheRse(CONFIG, { ...CONTEXTE, taches: { ...taches, modele: 'unique', nomConstructeur: 'Opus' }, mesures });
    expect(avec).toContain('| `#/admin/annuaire` | 1200 | 2 | 3.81 Mo | 45 Ko |');
    expect(avec).toContain('maximum mesuré : 1200 éléments, 2 requête(s), 45 Ko ajoutés');
    expect(avec).toContain('1 dépassement(s) de budget');
    expect(avec).toContain('Dernière mesure : 2026-11-20');
    expect(avec).toContain(
      '4 tâche(s) fonctionnelle(s), toutes construites par l’agent Constructeur (Opus), qui réalise aussi les tâches Expert',
    );
  });

  it('les défauts de registre.ts doivent suivre MODE_SOBRE_PAR_DEFAUT', () => {
    const r = projet();
    expect(erreursDefautsSobres(r)).toEqual([]);
    const conforme =
      'decor: z.boolean().default(!MODE_SOBRE_PAR_DEFAUT),\n  transparenceReduite: z.boolean().default(MODE_SOBRE_PAR_DEFAUT),\n';
    ecrire(r, 'src/core/themes/registre.ts', conforme);
    expect(erreursDefautsSobres(r)).toEqual([]);
    ecrire(r, 'src/core/themes/registre.ts', conforme.replace('default(!MODE_SOBRE_PAR_DEFAUT)', 'default(true)'));
    expect(erreursDefautsSobres(r)).toHaveLength(1);
  });

  it('rapport de mesures illisible ou absent : ignoré', () => {
    const r = projet();
    expect(lireMesures(r)).toBeNull();
    ecrire(r, 'reports/sobriete.json', '{ pas du json');
    expect(lireMesures(r)).toBeNull();
    ecrire(r, 'reports/sobriete.json', JSON.stringify({ ecrans: [] }));
    expect(lireMesures(r)).toEqual({ ecrans: [] });
  });

  it('le RGESN reprend le mode et les budgets de sobriété', () => {
    const rgesn = documents(CONFIG, { ...CONTEXTE, sobriete: { ...SOBRIETE_DEFAUT, mode: 'sobre' } })['docs/conformite/RGESN.md'];
    expect(rgesn).toContain('par défaut (D7)');
    expect(rgesn).toContain('au plus 1000 éléments, 10 requêtes et 1 Mo ajoutés');
    expect(rgesn).toContain('contrôlé en fin de lot');
  });
});

describe('audit RGAA 4.1.2 (v15)', () => {
  const ref = lireReferentielRgaa('.');

  it('référentiel officiel complet : 13 thèmes, 106 critères, chacun avec ses tests', () => {
    expect(ref.referentiel).toBe('RGAA 4.1.2');
    expect(ref.licence).toMatch(/Licence Ouverte/);
    expect(ref.themes).toHaveLength(13);
    const criteres = criteresRgaa(ref);
    expect(criteres).toHaveLength(106);
    expect(new Set(criteres.map((c) => c.numero)).size).toBe(106);
    expect(criteres.every((c) => c.titre && c.tests.length > 0)).toBe(true);
  });

  it('audit initial : tout « à tester », taux non calculable, état en cours', () => {
    const b = bilanRgaa(auditRgaaInitial(ref), ref);
    expect(b).toMatchObject({ total: 106, aTester: 106, conformes: 0, nonConformes: 0, taux: null, etat: 'en-cours' });
  });

  it('taux = conformes / (conformes + non conformes) ; non applicables exclus', () => {
    const a = auditRgaaInitial(ref);
    const ids = Object.keys(a.criteres);
    ids.forEach((n, i) => (a.criteres[n].statut = i < 60 ? 'conforme' : i < 80 ? 'non-conforme' : 'non-applicable'));
    a.criteres['1.1'].commentaire = 'Logo sans alternative';
    const b = bilanRgaa(a, ref);
    expect(b).toMatchObject({ conformes: 60, nonConformes: 20, nonApplicables: 26, aTester: 0, taux: 75, etat: 'partiellement' });
    expect(b.nonConformites).toHaveLength(20);
    expect(b.nonConformites.find((n) => n.numero === '1.1')).toBeUndefined();
  });

  it('états : totalement (100 %), non conforme (moins de 50 %)', () => {
    const a = auditRgaaInitial(ref);
    for (const n of Object.keys(a.criteres)) a.criteres[n].statut = 'conforme';
    expect(bilanRgaa(a, ref).etat).toBe('totalement');
    for (const n of Object.keys(a.criteres)) a.criteres[n].statut = 'non-conforme';
    expect(bilanRgaa(a, ref)).toMatchObject({ taux: 0, etat: 'non-conforme' });
  });

  it('fusion : conserve les statuts saisis, ajoute les critères manquants, retire les inconnus', () => {
    const existant = {
      version: 1,
      perimetre: 'Accueil, Tickets',
      criteres: { 1.1: { statut: 'conforme', commentaire: 'ok' }, 99.9: { statut: 'conforme' } },
    };
    const f = fusionnerAuditRgaa(existant, ref);
    expect(f.perimetre).toBe('Accueil, Tickets');
    expect(f.criteres['1.1']).toEqual({ statut: 'conforme', commentaire: 'ok' });
    expect(f.criteres['13.12'].statut).toBe('a-tester');
    expect(f.criteres['99.9']).toBeUndefined();
    expect(Object.keys(f.criteres)).toHaveLength(106);
  });

  it('erreurs de saisie : statut inconnu et critère inconnu', () => {
    const e = erreursAuditRgaa({ criteres: { 1.1: { statut: 'ok' }, 42.1: { statut: 'conforme' } } }, ref);
    expect(e).toHaveLength(2);
    expect(e.join(' ')).toMatch(/1\.1.*statut « ok »/);
    expect(e.join(' ')).toMatch(/42\.1.*inconnu/);
  });

  it('grille et déclaration reprennent le bilan', () => {
    const a = auditRgaaInitial(ref);
    for (const n of Object.keys(a.criteres)) a.criteres[n].statut = 'conforme';
    a.criteres['3.2'] = { statut: 'non-conforme', commentaire: 'Texte gris | trop clair' };
    const rgaa = { ref, audit: a, bilan: bilanRgaa(a, ref) };
    const g = grille(rgaa);
    expect(g).toContain('| Critères évalués | 106 / 106 |');
    expect(g).toContain('99,1 %');
    expect(g).toContain('| 3.2 |');
    expect(g).toContain('Texte gris \\| trop clair');
    // Sans audit externe : auto-évaluation, aucun état de conformité déclaré.
    const auto = declaration(CONFIG, 'Contrats', rgaa);
    expect(auto).toContain('**Auto-évaluation**');
    expect(auto).not.toMatch(/\*\*(partiellement|totalement) conforme\*\*/);
    const d = declaration(CONFIG, 'Contrats', { ...rgaa, audit: { ...a, externe: true, auditeur: 'Cabinet fictif' } });
    expect(d).toContain('**partiellement conforme**');
    expect(d).toContain('Audit externe réalisé par Cabinet fictif');
    expect(d).toContain('Critère 3.2');
    expect(declaration(CONFIG, 'Contrats', null)).toContain('**Non évaluée**');
    expect(grille(null)).toContain('Référentiel');
  });

  it('relecture v15 : champs saisis conservés, commentaire non textuel refusé, saisie neutralisée', () => {
    const a = auditRgaaInitial(ref);
    a.criteres['1.1'] = { statut: 'conforme', commentaire: '', ecrans: ['#/accueil'], testeur: 'A. Martin' };
    expect(fusionnerAuditRgaa(a, ref).criteres['1.1']).toMatchObject({ ecrans: ['#/accueil'], testeur: 'A. Martin' });
    a.criteres['1.2'] = { statut: 'non-conforme', commentaire: ['a', 'b'] };
    expect(erreursAuditRgaa(a, ref).join()).toMatch(/1\.2 : le commentaire doit être un texte/);
    expect(typeof bilanRgaa(a, ref).nonConformites[0].commentaire).toBe('string');
    for (const n of Object.keys(a.criteres)) a.criteres[n] = { statut: 'conforme', commentaire: '' };
    a.criteres['3.2'] = {
      statut: 'non-conforme',
      commentaire: 'x)\n\n## État de conformité\n\n**totalement conforme** <script>alert(1)</script>',
    };
    const rgaa = { ref, audit: a, bilan: bilanRgaa(a, ref) };
    const d = declaration(CONFIG, 'Contrats', rgaa);
    expect(d.match(/^## État de conformité$/gm)).toHaveLength(1);
    expect(d).not.toContain('<script>');
    expect(grille(rgaa)).not.toContain('<script>');
  });
});
