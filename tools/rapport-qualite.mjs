// Rapport qualité (v11) : rassemble les preuves produites par les contrôles du kit dans reports/qualite.json.
//
// node tools/rapport-qualite.mjs            → écrit reports/qualite.json (fin de `npm run check:lot`, après un contrôle réussi)
// node tools/rapport-qualite.mjs --integrer → si le module optionnel « qualite » est installé (src/modules/qualite),
//                                             copie le rapport dans src/modules/qualite/data/rapport.genere.json avec la
//                                             version livrée (appelé par `npm run build`) ; sinon ne fait rien.
//
// 8 domaines : sécurité, RGPD, accessibilité, sobriété, compatibilité, dépendances, robustesse, qualité du code.
// Chaque contrôle porte un statut (ok, ameliorer, nonconforme), une fiabilité (verifie : prouvé par un test exécuté ;
// heuristique : détecté, à confirmer ; declaratif : renseigné au cadrage ; indicatif : estimation) et, s'il n'est pas
// ok, une préconisation, l'endroit où agir et l'effort. Le rapport décrit le dernier contrôle de fin de lot réussi :
// ce qui bloque check:lot n'y figure donc jamais en « non conforme » ; il montre ce qui est prouvé et ce qui reste à faire.
import { execFileSync } from 'node:child_process';
import { etapesProuvees } from './etapes.mjs';
import { blocValidations } from './validations-vigie.mjs';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  bilanRgaa,
  champsAConfirmer,
  detecterVariante,
  erreursAuditRgaa,
  FICHIER_AUDIT_RGAA,
  FICHIER_CONFIG,
  fusionnerAuditRgaa,
  lireReferentielRgaa,
  nomApplication,
  SOBRIETE_DEFAUT,
} from './conformite.mjs';

export const RAPPORT = 'reports/qualite.json';
export const MODULE = 'src/modules/qualite';
export const RAPPORT_INTEGRE = `${MODULE}/data/rapport.genere.json`;
export const DOMAINES = ['securite', 'rgpd', 'accessibilite', 'sobriete', 'compatibilite', 'dependances', 'robustesse', 'code'];

const lireJson = (chemin) => {
  try {
    return JSON.parse(readFileSync(chemin, 'utf8'));
  } catch {
    return null;
  }
};

/** Contrôle « Audit RGAA » : avancement et taux saisis par l'auditeur (déclaratif), d'après le bilan de RGAA-AUDIT.json. */
export function controleAuditRgaa(b) {
  const reco = (preconisation) => ({ preconisation, ou: FICHIER_AUDIT_RGAA, effort: 'fort' });
  if (!b)
    return c('audit-rgaa', 'Audit RGAA humain', 'ameliorer', 'declaratif', 'Grille RGAA générée, à compléter par un auditeur.', {
      preconisation: 'Faire réaliser l’audit RGAA et compléter la déclaration d’accessibilité.',
      ou: 'docs/conformite/GRILLE-RGAA.md',
      effort: 'fort',
    });
  const taux = b.taux === null ? '—' : `${String(b.taux).replace('.', ',')} %`;
  const evalues = b.total - b.aTester;
  if (evalues === 0)
    return c(
      'audit-rgaa',
      'Audit RGAA 4.1.2',
      'ameliorer',
      'declaratif',
      `Audit non commencé : 0 critère évalué sur ${b.total}.`,
      reco('Faire réaliser l’audit (statut de chaque critère), puis `npm run conformite`.'),
    );
  if (b.aTester)
    return c(
      'audit-rgaa',
      'Audit RGAA 4.1.2',
      b.nonConformes ? 'nonconforme' : 'ameliorer',
      'declaratif',
      `Audit en cours : ${evalues} critère(s) évalué(s) sur ${b.total}, taux provisoire ${taux}, ${b.nonConformes} non-conformité(s).`,
      reco(b.nonConformes ? 'Corriger les non-conformités relevées et terminer l’audit.' : 'Terminer l’audit des critères restants.'),
    );
  return c(
    'audit-rgaa',
    'Audit RGAA 4.1.2',
    b.etat === 'totalement' ? 'ok' : b.etat === 'partiellement' ? 'ameliorer' : 'nonconforme',
    'declaratif',
    `Audit terminé : ${taux} de conformité (${b.conformes} conformes, ${b.nonConformes} non conformes, ${b.nonApplicables} non applicables).`,
    reco('Corriger les non-conformités relevées, puis mettre à jour l’audit.'),
  );
}

/** Score d'un domaine : sans écart = 1, à améliorer = ½, non conforme = 0 (100 si aucun contrôle). */
export function scoreDomaine(domaine) {
  const n = domaine.controles.length;
  if (!n) return 100;
  const ok = domaine.controles.filter((c) => c.statut === 'ok').length;
  const am = domaine.controles.filter((c) => c.statut === 'ameliorer').length;
  return Math.round((100 * (ok + am / 2)) / n);
}

/** Référence (norme, standard, ou choix du kit) sur laquelle s'appuie chaque contrôle, affichée dans le rapport. */
export const REFERENCES = {
  csp: 'W3C Content Security Policy ; OWASP Top 10 2021 A05',
  secrets: 'CWE-798',
  audit: 'OWASP Top 10 2021 A06 ; gravité CVSS',
  droits: 'OWASP Top 10 2021 A01',
  'acces-fichiers': 'OWASP Top 10 2021 A01',
  intrusion: 'OWASP WSTG (non réalisé par le kit)',
  registre: 'RGPD art. 13 et 30',
  'base-legale': 'RGPD art. 6',
  'a-confirmer': 'RGPD art. 5.2 et 37 à 39',
  purge: 'RGPD art. 5.1.e',
  tiers: 'Loi Informatique et Libertés art. 82',
  wcag: 'WCAG 2.2 A et AA (règles automatiques axe-core)',
  mineures: 'WCAG 2.2 A et AA (règles automatiques axe-core)',
  clavier: 'WCAG 2.1.2, 2.4.3 (échec F44 seulement), 2.4.7, 1.4.11 (contour de focus)',
  mobile: 'RGAA 10.11 ; WCAG 1.4.10 (redistribution à 320 px) ; WCAG 2.5.8 (taille des cibles, signalé)',
  'audit-rgaa': 'RGAA 4.1.2',
  dom: 'Indicateur de la méthode EcoIndex ; seuil choisi par le kit',
  requetes: 'Indicateur de la méthode EcoIndex ; seuil choisi par le kit',
  poids: 'Indicateur de la méthode EcoIndex ; budget choisi par le kit',
  mode: 'RGESN 2024 (partiel)',
  chromium: 'Aucune norme : tests réels sur Chromium',
  themes: 'WCAG 1.4.3 ; 1.4.11 (focus seulement)',
  autres: 'Aucune norme',
  versions: 'OWASP Top 10 2021 A08',
  skills: 'OWASP Top 10 2021 A08',
  moderees: 'Gravité CVSS',
  outils: 'OWASP Top 10 2021 A06 ; gravité CVSS',
  couverture: 'Seuil choisi par le kit (90 %)',
  mutation: 'Seuil choisi par le kit (75 %)',
  tracabilite: 'Liaison règles ↔ tests (inspirée d’ISO/IEC/IEEE 29148)',
  typage: 'Conventions des outils (TypeScript strict, ESLint, Prettier)',
  frontieres: 'Architecture du kit (dependency-cruiser)',
  relecture: 'Inspirée d’ISO/IEC 20246 (déclarative)',
};

const c = (id, nom, statut, fiabilite, detail, reco = null) => ({
  reference: REFERENCES[id] ?? null,
  id,
  nom,
  statut,
  fiabilite,
  detail,
  preconisation: statut === 'ok' ? null : (reco?.preconisation ?? null),
  ou: statut === 'ok' ? null : (reco?.ou ?? null),
  effort: statut === 'ok' ? null : (reco?.effort ?? null),
});
const pct = (x) => `${Math.round(x)} %`;
const mo = (octets) => `${(octets / 1024 / 1024).toFixed(2).replace('.', ',')} Mo`;

/**
 * Construit le rapport à partir des entrées collectées (fonction pure, testée).
 * `e` : { date, commit, modifsNonCommitees, application, variante, pkg, conformite, sobriete, accessibilite,
 *         couverture, mutation, audit, csp, testsDroits, testsPurge, testsE2e, relectures, precedent }
 */
/** Formats attendus dans reports/mobile.json (tests/e2e/lot/mobile.lot.spec.ts). */
const FORMATS_MOBILE = ['telephone', 'tablette-portrait', 'tablette-paysage'];

/** Affichage téléphone et tablette (v24.2) : reports/mobile.json écrit par tests/e2e/lot/mobile.lot.spec.ts. */
function controleMobile(mobile) {
  const formats = Object.entries(mobile?.formats ?? {});
  const nom = (liste) => `Téléphone et tablette (${liste.length ? liste.join(', ') : '320, 768, 1024'} px)`;
  if (!formats.length)
    return c('mobile', nom([]), 'ameliorer', 'indicatif', 'Pas de mesure.', {
      preconisation: 'Lancer `npm run e2e:lot`.',
      ou: 'terminal',
      effort: 'faible',
    });
  const largeurs = formats.map(([, f]) => f.largeur).sort((x, y) => x - y);
  const manquants = FORMATS_MOBILE.filter((f) => !mobile.formats[f]);
  const problemes = formats.flatMap(([, f]) =>
    (f.ecrans ?? []).flatMap(({ route, mesure: m }) => [
      ...(m.largeurPage > m.largeurFenetre ? [`${f.largeur} px · ${route} défile horizontalement`] : []),
      ...(m.zonesQuiDefilent ?? []).map((z) => `${f.largeur} px · ${route} défile horizontalement dans ${z}`),
      ...(m.textes ?? []).map((t) => `${f.largeur} px · ${route} · ${t}`),
    ]),
  );
  const cibles = formats.reduce((n, [, f]) => n + (f.ecrans ?? []).reduce((k, x) => k + (x.mesure.cibles?.length ?? 0), 0), 0);
  const ecrans = Math.max(...formats.map(([, f]) => f.ecrans?.length ?? 0));
  const reserves = [
    ...(cibles ? [`${cibles} cible(s) tactile(s) trop petite(s) ou trop serrée(s) à revoir`] : []),
    ...(manquants.length ? [`format(s) non mesuré(s) : ${manquants.join(', ')}`] : []),
  ];
  return c(
    'mobile',
    nom(largeurs),
    problemes.length ? 'nonconforme' : reserves.length ? 'ameliorer' : 'ok',
    'verifie',
    problemes.length
      ? `${problemes.length} débordement(s) : ${problemes.slice(0, 2).join(' ; ')}.`
      : `${ecrans} écran(s) à ${largeurs.join(', ')} px : aucun défilement horizontal, aucun texte hors de sa boîte${reserves.length ? ` ; ${reserves.join(' ; ')}` : ''}. Fiches et fenêtres ouvertes : à vérifier à la passe de design.`,
    {
      preconisation: problemes.length
        ? 'Corriger les débordements listés dans reports/mobile.json (skill interface-socle § 5).'
        : manquants.length
          ? 'Relancer `npm run e2e:lot` (tous les formats).'
          : 'Agrandir ou espacer les cibles listées dans reports/mobile.json (24 px au moins).',
      ou: 'reports/mobile.json',
      effort: 'moyen',
    },
  );
}

export function construireRapport(e) {
  const etapes = e.etapes ?? new Set();
  const prouve = (...noms) => noms.every((n) => etapes.has(n));
  const nonProuve = (id, nom) =>
    c(
      id,
      nom,
      'ameliorer',
      'indicatif',
      'Non prouvé pour l’état actuel du code (contrôle complet absent ou antérieur aux modifications).',
      {
        preconisation: 'Lancer `npm run check:lot`.',
        ou: 'terminal',
        effort: 'faible',
      },
    );
  const budgetMo = e.pkg.budget?.fichierMo ?? 3.5;
  const sob = { ...SOBRIETE_DEFAUT, ...(e.pkg.sobriete ?? {}) };
  const ecrans = e.sobriete?.ecrans ?? [];
  const domaines = [];

  // Sécurité
  const auditHautes = e.audit ? (e.audit.high ?? 0) + (e.audit.critical ?? 0) : null;
  domaines.push({
    id: 'securite',
    limite: 'Contrôles automatiques : ni test d’intrusion ni revue de sécurité humaine.',
    controles: [
      c(
        'csp',
        'Politique de sécurité (CSP)',
        e.csp ? 'ok' : 'nonconforme',
        'verifie',
        e.csp
          ? 'Balise CSP présente dans le fichier livré : aucune connexion hors de la liste autorisée.'
          : 'Aucune CSP dans le fichier livré.',
        { preconisation: 'Rétablir l’étape `node tools/csp.mjs` du script build.', ou: 'package.json « build »', effort: 'faible' },
      ),
      prouve('secrets')
        ? c(
            'secrets',
            'Aucun secret dans le dépôt',
            'ok',
            'verifie',
            'Recherche de secrets (secretlint) sans alerte au dernier contrôle complet, sur ce code.',
          )
        : nonProuve('secrets', 'Aucun secret dans le dépôt'),
      auditHautes === null
        ? c(
            'audit',
            'Failles connues des dépendances',
            'ameliorer',
            'indicatif',
            'Détail de l’audit npm indisponible (pas de réponse du registre) ; le contrôle bloquant de check:lot est passé.',
            {
              preconisation: 'Relancer `npm audit --omit=dev` avec un accès réseau.',
              ou: 'terminal',
              effort: 'faible',
            },
          )
        : c(
            'audit',
            'Failles connues des dépendances',
            auditHautes ? 'nonconforme' : 'ok',
            'verifie',
            auditHautes
              ? `${auditHautes} faille(s) haute(s) ou critique(s).`
              : 'Aucune faille haute ou critique (npm audit, dépendances livrées).',
            {
              preconisation: 'Mettre à jour les dépendances signalées (`npm audit`).',
              ou: 'package.json',
              effort: 'moyen',
            },
          ),
      c(
        'droits',
        'Droits par rôle testés',
        e.testsDroits > 0 ? 'ok' : 'ameliorer',
        'heuristique',
        e.testsDroits > 0 ? `${e.testsDroits} fichier(s) de tests sur les droits et les permissions.` : 'Aucun test de droits repéré.',
        { preconisation: 'Ajouter des tests par rôle sur chaque action sensible.', ou: 'src/**/permissions*.test.ts', effort: 'moyen' },
      ),
      e.variante === 'V1'
        ? c(
            'acces-fichiers',
            'Accès aux fichiers',
            'ameliorer',
            'declaratif',
            'V1 : qui peut lire le dossier partagé peut lire les fichiers JSON ; la connexion n’est pas une barrière de sécurité.',
            {
              preconisation: 'Restreindre les droits du dossier partagé aux seuls utilisateurs de l’application.',
              ou: 'droits du dossier partagé',
              effort: 'faible',
            },
          )
        : e.variante === 'V3'
          ? c(
              'acces-fichiers',
              'Règles d’accès en base (RLS)',
              'ameliorer',
              'declaratif',
              'Écrites dans les migrations ; leurs tests SQL ne font pas partie du contrôle de fin de lot.',
              {
                preconisation: 'Lancer `npm run supabase:tester` sur une base de test et consigner le résultat.',
                ou: 'supabase/tests',
                effort: 'faible',
              },
            )
          : c(
              'acces-fichiers',
              'Contrôle d’accès côté serveur',
              e.testsServeur > 0 ? 'ok' : 'ameliorer',
              'heuristique',
              e.testsServeur > 0
                ? `${e.testsServeur} fichier(s) de tests du serveur exécutés au contrôle de fin de lot.`
                : 'Aucun test du serveur repéré.',
              { preconisation: 'Tester chaque route du serveur avec un compte sans droit.', ou: 'server/', effort: 'moyen' },
            ),
      c('intrusion', 'Test d’intrusion', 'ameliorer', 'declaratif', 'Non réalisé par le kit.', {
        preconisation: 'Faire réaliser un test d’intrusion avant toute ouverture sur Internet.',
        ou: 'équipe sécurité',
        effort: 'fort',
      }),
    ],
  });

  // RGPD
  const restants = e.conformite ? champsAConfirmer(e.conformite) : null;
  const baseLegale = restants?.includes('donneesPersonnelles.baseLegale');
  domaines.push({
    id: 'rgpd',
    limite: 'Documents préparatoires : le DPO reste juge de la conformité.',
    controles: [
      c(
        'registre',
        'Registre et information',
        e.conformite ? 'ok' : 'nonconforme',
        'verifie',
        e.conformite ? 'Registre RGPD, déclaration et fiche RSE générés et à jour.' : 'Pas de configuration de conformité.',
        {
          preconisation: 'Renseigner src/conformite.json (question D6) puis `npm run conformite`.',
          ou: FICHIER_CONFIG,
          effort: 'moyen',
        },
      ),
      c(
        'base-legale',
        'Base légale',
        baseLegale ? 'nonconforme' : restants ? 'ok' : 'ameliorer',
        'declaratif',
        baseLegale ? 'Encore « à confirmer ».' : restants ? 'Renseignée.' : 'Inconnue.',
        {
          preconisation: 'Faire valider la base légale par le DPO et la reporter au registre.',
          ou: FICHIER_CONFIG,
          effort: 'faible',
        },
      ),
      c(
        'a-confirmer',
        'Points à confirmer',
        restants && restants.filter((r) => r !== 'donneesPersonnelles.baseLegale').length === 0 ? 'ok' : 'ameliorer',
        'declaratif',
        restants
          ? `${restants.filter((r) => r !== 'donneesPersonnelles.baseLegale').length} point(s) « à confirmer » (finalité, catégories, contacts).`
          : 'Inconnus.',
        {
          preconisation: 'Compléter les contacts (DPO, responsable, référent accessibilité) et les catégories.',
          ou: FICHIER_CONFIG,
          effort: 'faible',
        },
      ),
      c(
        'purge',
        'Purge et durée de conservation',
        e.testsPurge > 0 ? 'ok' : 'ameliorer',
        'heuristique',
        e.testsPurge > 0
          ? `Purge testée (${e.testsPurge} fichier(s) de tests des modules). La purge du journal et des comptes du socle est lancée par l’administrateur, pas automatiquement.`
          : 'Aucun test de purge dans les modules de l’application ; la purge du journal et des comptes du socle est lancée par l’administrateur, pas automatiquement.',
        {
          preconisation: 'Tester la purge des données au-delà de la durée de conservation.',
          ou: 'src/**/purge*.test.ts',
          effort: 'moyen',
        },
      ),
      c(
        'tiers',
        'Aucun traceur ni service tiers',
        !e.csp ? 'ameliorer' : e.cspJoker ? 'nonconforme' : 'ok',
        e.csp ? 'verifie' : 'heuristique',
        !e.csp
          ? 'Non garanti sans CSP.'
          : e.cspJoker
            ? 'La CSP autorise tout projet *.supabase.co : l’adresse exacte du projet (VITE_SUPABASE_URL) n’était pas connue au build.'
            : 'La CSP interdit toute connexion hors de la liste autorisée.',
        {
          preconisation: 'Rétablir la CSP ; en V3, renseigner VITE_SUPABASE_URL avant le build.',
          ou: 'package.json « build »',
          effort: 'faible',
        },
      ),
    ],
  });

  // Accessibilité
  const a11y = e.accessibilite ?? [];
  // Un même écart (écran + règle) revient pour chaque thème : compté une fois.
  const uniques = (liste) => [...new Map(liste.map((v) => [`${v.route}|${v.id}`, v])).values()];
  const toutesV = a11y.flatMap((r) => r.violations);
  const graves = uniques(toutesV.filter((v) => v.impact === 'serious' || v.impact === 'critical'));
  const mineures = uniques(toutesV.filter((v) => v.impact !== 'serious' && v.impact !== 'critical'));
  const types = [...new Set(mineures.map((v) => v.id))];
  const ecransA11y = Math.max(0, ...a11y.map((r) => r.ecrans));
  domaines.push({
    id: 'accessibilite',
    limite: 'Tests automatiques : une partie seulement des critères RGAA ; un audit humain reste nécessaire.',
    controles: [
      c(
        'wcag',
        'WCAG 2.2 A et AA sans erreur grave',
        !a11y.length ? 'ameliorer' : graves.length ? 'nonconforme' : 'ok',
        a11y.length ? 'verifie' : 'indicatif',
        !a11y.length
          ? 'Pas de mesure disponible.'
          : graves.length
            ? `${graves.length} erreur(s) grave(s) : ${[...new Set(graves.map((v) => v.id))].slice(0, 4).join(', ')}.`
            : `${ecransA11y} écran(s), ${a11y.length} combinaison(s) de thèmes : aucune erreur grave.`,
        a11y.length
          ? { preconisation: 'Corriger les erreurs listées dans reports/accessibilite/.', ou: 'reports/accessibilite/', effort: 'moyen' }
          : { preconisation: 'Lancer `npm run e2e:lot`.', ou: 'terminal', effort: 'faible' },
      ),
      c(
        'mineures',
        'Écarts mineurs',
        mineures.length ? 'ameliorer' : 'ok',
        'verifie',
        mineures.length
          ? `${mineures.length} écart(s) modéré(s) ou mineur(s) : ${types.slice(0, 4).join(', ')}.`
          : 'Aucun écart modéré ou mineur détecté.',
        {
          preconisation: 'Corriger les écarts listés dans reports/accessibilite/.',
          ou: 'reports/accessibilite/',
          effort: 'faible',
        },
      ),
      !e.clavier
        ? c('clavier', 'Navigation au clavier', 'ameliorer', 'indicatif', 'Pas de mesure.', {
            preconisation: 'Lancer `npm run e2e:lot`.',
            ou: 'terminal',
            effort: 'faible',
          })
        : c(
            'clavier',
            'Navigation au clavier',
            e.clavier.problemes?.length ? 'nonconforme' : 'ok',
            'verifie',
            e.clavier.problemes?.length
              ? `${e.clavier.problemes.length} problème(s) : ${e.clavier.problemes.slice(0, 2).join(' ; ')}.`
              : `${e.clavier.ecrans} écran(s), ${e.clavier.focusVerifies} focus vérifiés : lien d’évitement, focus visible (contour d’au moins 3:1), aucun piège, aucun tabindex positif. L’ordre logique de lecture reste à l’audit humain.`,
            { preconisation: 'Corriger les problèmes listés dans reports/clavier.json.', ou: 'reports/clavier.json', effort: 'moyen' },
          ),
      controleMobile(e.mobile),
      controleAuditRgaa(e.rgaa),
    ],
  });

  // Sobriété
  const domMax = ecrans.length ? Math.max(...ecrans.map((x) => x.dom)) : null;
  const ecranLourd = ecrans.find((x) => x.dom === domMax);
  const poidsOuverture = ecrans.length ? Math.max(...ecrans.map((x) => x.poidsKo)) * 1024 : null;
  const ajoutMax = ecrans.length ? Math.max(...ecrans.map((x) => x.ajoutKo ?? 0)) * 1024 : null;
  const partBudget = poidsOuverture === null ? null : poidsOuverture / (budgetMo * 1024 * 1024);
  domaines.push({
    id: 'sobriete',
    limite: 'Indicateurs de la méthode EcoIndex sans sa note (licence) : extension GreenIT-Analysis pour l’obtenir.',
    controles: [
      domMax === null
        ? c('dom', 'Éléments par écran', 'ameliorer', 'indicatif', 'Pas de mesure.', {
            preconisation: 'Lancer `npm run e2e:lot`.',
            ou: 'terminal',
            effort: 'faible',
          })
        : c(
            'dom',
            'Éléments par écran',
            domMax > sob.domMax * 0.8 ? 'ameliorer' : 'ok',
            'verifie',
            `${domMax} au plus (${ecranLourd?.route}) pour un budget de ${sob.domMax}.`,
            {
              preconisation: `Alléger ${ecranLourd?.route} : pagination, listes repliées ou virtualisées.`,
              ou: ecranLourd?.route ?? null,
              effort: 'moyen',
            },
          ),
      c(
        'requetes',
        'Requêtes par écran',
        !ecrans.length
          ? 'ameliorer'
          : Math.max(...ecrans.map((x) => x.requetes)) > sob.requetesMax
            ? 'nonconforme'
            : Math.max(...ecrans.map((x) => x.requetes)) > sob.requetesMax * 0.8
              ? 'ameliorer'
              : 'ok',
        ecrans.length ? 'verifie' : 'indicatif',
        ecrans.length ? `${Math.max(...ecrans.map((x) => x.requetes))} au plus pour un budget de ${sob.requetesMax}.` : 'Pas de mesure.',
        { preconisation: 'Lancer `npm run e2e:lot`.', ou: 'terminal', effort: 'faible' },
      ),
      partBudget === null
        ? c('poids', 'Poids du fichier', 'ameliorer', 'indicatif', 'Pas de mesure.', {
            preconisation: 'Lancer `npm run e2e:lot`.',
            ou: 'terminal',
            effort: 'faible',
          })
        : c(
            'poids',
            'Poids du fichier',
            partBudget > 0.85 ? 'ameliorer' : 'ok',
            'verifie',
            `${mo(poidsOuverture)} pour ${budgetMo} Mo autorisés (${pct(partBudget * 100)}).`,
            {
              preconisation: 'Retirer les bibliothèques, polices ou icônes inutilisées.',
              ou: 'npm run budget',
              effort: 'moyen',
            },
          ),
      c(
        'mode',
        'Mode sobre',
        'ok',
        'indicatif',
        sob.mode === 'sobre' ? 'Activé par défaut (D7).' : 'Disponible pour l’administrateur (D7).',
      ),
    ],
  });

  // Compatibilité
  domaines.push({
    id: 'compatibilite',
    limite: 'Seul Chromium (Edge, Chrome) est testé automatiquement.',
    controles: [
      c(
        'chromium',
        'Edge et Chrome',
        e.testsE2e > 0 ? 'ok' : 'ameliorer',
        'heuristique',
        `${e.testsE2e} parcours de bout en bout propres à l’application (hors parcours du kit), exécutés par le contrôle de fin de lot.`,
        {
          preconisation: 'Écrire des parcours de bout en bout pour les écrans principaux.',
          ou: 'tests/e2e/',
          effort: 'moyen',
        },
      ),
      c(
        'themes',
        'Thèmes clair, sombre et contraste élevé',
        a11y.length && prouve('test') ? 'ok' : 'ameliorer',
        a11y.length && prouve('test') ? 'verifie' : 'indicatif',
        a11y.length
          ? `${a11y.filter((x) => !/^(ecrans|etats)-/.test(x.nom ?? '')).length} combinaison(s) thème × mode contrôlées (axe-core, accueil) ; contrastes du texte, du texte secondaire et du focus de chaque thème testés${prouve('test') ? '' : ' (tests unitaires non prouvés pour ce code)'}.`
          : 'Pas de mesure.',
        { preconisation: 'Lancer `npm run check:lot`.', ou: 'terminal', effort: 'faible' },
      ),
      c(
        'autres',
        'Firefox et Safari',
        'ameliorer',
        'indicatif',
        e.variante === 'V1' ? 'Non testés ; l’accès au dossier partagé n’existe que dans Edge et Chrome.' : 'Non testés.',
        {
          preconisation: 'Vérifier que le parc n’utilise que Edge ou Chrome, sinon tester les autres navigateurs.',
          ou: 'parc informatique',
          effort: 'faible',
        },
      ),
    ],
  });

  // Dépendances
  const moderees = e.audit ? (e.audit.moderate ?? 0) : null;
  domaines.push({
    id: 'dependances',
    limite: 'Valable à la date de mesure : les failles connues évoluent chaque semaine.',
    controles: [
      !e.versions
        ? c('versions', 'Versions figées', 'ameliorer', 'indicatif', 'Pas de mesure.', {
            preconisation: 'Relancer le rapport depuis la racine du projet.',
            ou: 'terminal',
            effort: 'faible',
          })
        : c(
            'versions',
            'Versions figées',
            !e.versions.inexactes.length && e.versions.verrou && e.versions.verrouCoherent && e.versions.verrouIntegre !== false
              ? 'ok'
              : 'ameliorer',
            'verifie',
            [
              e.versions.inexactes.length ? `versions non exactes : ${e.versions.inexactes.slice(0, 4).join(', ')}` : 'versions exactes',
              e.versions.verrou ? 'verrou package-lock.json présent' : 'verrou package-lock.json absent',
              e.versions.verrouCoherent ? 'cohérent avec package.json' : 'incohérent avec package.json (npm install à relancer)',
              e.versions.verrouIntegre === false
                ? 'paquet sans empreinte ou hors du registre npm'
                : 'tous les paquets du registre npm, avec empreinte',
            ].join(' ; ') + '.',
            {
              preconisation: 'Figer les versions exactes, puis `npm install` pour remettre le verrou en cohérence.',
              ou: 'package.json',
              effort: 'faible',
            },
          ),
      prouve('skills')
        ? c(
            'skills',
            'Skills vérifiés',
            'ok',
            'verifie',
            'Empreintes des skills tiers conformes au verrou au dernier contrôle complet (intégrité locale, pas la provenance).',
          )
        : nonProuve('skills', 'Skills vérifiés'),
      moderees === null
        ? c('moderees', 'Failles modérées', 'ameliorer', 'indicatif', 'Non vérifiées (audit hors ligne).', {
            preconisation: 'Relancer `npm audit` avec un accès réseau.',
            ou: 'terminal',
            effort: 'faible',
          })
        : c(
            'moderees',
            'Failles modérées',
            moderees ? 'ameliorer' : 'ok',
            'verifie',
            moderees ? `${moderees} faille(s) modérée(s).` : 'Aucune faille modérée.',
            {
              preconisation: 'Planifier la mise à jour des dépendances concernées.',
              ou: 'package.json',
              effort: 'moyen',
            },
          ),
      e.auditOutils === null || e.auditOutils === undefined
        ? c('outils', 'Failles des outils de construction', 'ameliorer', 'indicatif', 'Non vérifiées (audit hors ligne).', {
            preconisation: 'Relancer `npm audit` avec un accès réseau.',
            ou: 'terminal',
            effort: 'faible',
          })
        : c(
            'outils',
            'Failles des outils de construction',
            (e.auditOutils.critical ?? 0) + (e.auditOutils.high ?? 0) ? 'ameliorer' : 'ok',
            'verifie',
            `${e.auditOutils.critical ?? 0} critique(s), ${e.auditOutils.high ?? 0} haute(s) dans les outils (tests, construction), non livrés dans l’application mais utilisés pour la produire.`,
            {
              preconisation: 'Mettre à jour les outils signalés par `npm audit` (souvent une version majeure).',
              ou: 'package.json',
              effort: 'moyen',
            },
          ),
    ],
  });

  // Robustesse
  const couv = e.couverture;
  domaines.push({
    id: 'robustesse',
    limite: 'Couverture et mutation portent sur les règles métier (domain/).',
    controles: [
      couv === null && e.couvertureVide
        ? c(
            'couverture',
            'Règles métier couvertes',
            'ameliorer',
            'indicatif',
            'Aucune règle métier dans les modules de l’application pour l’instant (modules du kit exclus du calcul).',
            {
              preconisation: 'Écrire les règles métier dans les dossiers domain/ des modules, avec leurs tests.',
              ou: 'src/modules/',
              effort: 'moyen',
            },
          )
        : couv === null
          ? c('couverture', 'Règles métier couvertes', 'ameliorer', 'indicatif', 'Pas de mesure.', {
              preconisation: 'Lancer `npm run couverture`.',
              ou: 'terminal',
              effort: 'faible',
            })
          : c(
              'couverture',
              'Règles métier couvertes',
              couv >= 90 ? 'ok' : 'ameliorer',
              'verifie',
              `${pct(couv)} des lignes des règles métier testées (seuil 90 %).`,
              {
                preconisation: 'Ajouter les tests manquants des règles métier.',
                ou: 'src/**/domain/',
                effort: 'moyen',
              },
            ),
      e.mutation === null
        ? c('mutation', 'Tests de mutation', 'ameliorer', 'indicatif', 'Non lancés à ce lot (prévus selon « controles.mutation »).', {
            preconisation: 'Lancer `npm run mutation`.',
            ou: 'terminal',
            effort: 'moyen',
          })
        : c('mutation', 'Tests de mutation', e.mutation >= 75 ? 'ok' : 'ameliorer', 'verifie', `Score de mutation : ${pct(e.mutation)}.`, {
            preconisation: 'Renforcer les tests des règles dont les mutants survivent.',
            ou: 'reports/mutation/',
            effort: 'moyen',
          }),
      prouve('tracabilite')
        ? c(
            'tracabilite',
            'Traçabilité règles ↔ tests',
            'ok',
            'verifie',
            'Chaque règle métier est citée dans le titre d’au moins un test ; tâches et plan concordent (liaison vérifiée, pas le contenu des tests).',
          )
        : nonProuve('tracabilite', 'Traçabilité règles ↔ tests'),
    ],
  });

  // Qualité du code
  domaines.push({
    id: 'code',
    limite: 'Juge la forme et l’organisation, pas la conception.',
    controles: [
      prouve('typecheck', 'lint', 'format')
        ? c(
            'typage',
            'Typage, lint et format',
            'ok',
            'verifie',
            'TypeScript strict, ESLint (sans avertissement) et Prettier sans erreur au dernier contrôle complet, sur ce code.',
          )
        : nonProuve('typage', 'Typage, lint et format'),
      prouve('deps')
        ? c(
            'frontieres',
            'Frontières entre modules',
            'ok',
            'verifie',
            'Aucun import interdit entre modules (dependency-cruiser), sur ce code.',
          )
        : nonProuve('frontieres', 'Frontières entre modules'),
      c(
        'relecture',
        'Relecture indépendante',
        e.relectures > 0 ? 'ok' : 'ameliorer',
        'heuristique',
        e.relectures > 0
          ? `${e.relectures} relecture(s) de lot indépendante(s) et acceptée(s), diff relu nommé.`
          : 'Aucune relecture de lot indépendante et acceptée, avec le diff relu nommé.',
        {
          preconisation: 'Faire relire le lot (`/relire-lot`, agent Relecteur).',
          ou: 'plan/relectures/',
          effort: 'moyen',
        },
      ),
    ],
  });

  // Lancé hors de check:lot, rien n'est prouvé : aucune mesure ne reste « vérifiée ».
  if (e.origine === 'manuel')
    for (const d of domaines) for (const x of d.controles) if (x.fiabilite === 'verifie') x.fiabilite = 'indicatif';
  const precedent = e.precedent?.domaines
    ? {
        date: e.precedent.date,
        commit: e.precedent.commit,
        scores: Object.fromEntries(e.precedent.domaines.map((d) => [d.id, scoreDomaine(d)])),
      }
    : null;
  return {
    format: 1,
    date: e.date,
    commit: e.commit,
    modifsNonCommitees: e.modifsNonCommitees,
    application: e.application,
    variante: e.variante,
    domaines,
    precedent,
    sobriete: poidsOuverture === null ? null : { poidsOuvertureOctets: poidsOuverture, ajoutMaxOctets: ajoutMax, ecrans: ecrans.length },
    origine: e.origine ?? 'check:lot',
    rgaa: e.rgaa ?? null,
    ...(e.validations ? { validations: e.validations } : {}),
  };
}

/** Compte les fichiers de tests dont le chemin correspond au motif. */
function compterTests(racine, motif, dossiers = ['src/modules'], contenu = null) {
  let n = 0;
  const parcourir = (d, rel) => {
    if (!existsSync(d)) return;
    for (const f of readdirSync(d, { withFileTypes: true })) {
      if (f.name === 'node_modules' || f.name.startsWith('.')) continue;
      const r = `${rel}/${f.name}`;
      // Les tests livrés avec le socle (modules admin et qualité) ne prouvent rien sur les modules métier.
      if (f.isDirectory()) {
        if (!/^src\/modules\/(admin|qualite)$/.test(r)) parcourir(join(d, f.name), r);
      } else if (
        /\.test\.tsx?$/.test(f.name) &&
        (motif.test(r) || (contenu !== null && contenu.test(readFileSync(join(d, f.name), 'utf8'))))
      )
        n += 1;
    }
  };
  for (const dossier of dossiers) parcourir(join(racine, ...dossier.split('/')), dossier);
  return n;
}

/** Compteurs de failles de `npm audit --json` (options en plus), `null` hors ligne. */
function auditJson(racine, options) {
  const windows = process.platform === 'win32';
  const lire = (texte) => {
    try {
      return JSON.parse(texte).metadata?.vulnerabilities ?? null;
    } catch {
      return null;
    }
  };
  try {
    return lire(
      execFileSync(windows ? 'npm.cmd' : 'npm', ['audit', '--json', ...options], {
        shell: windows,
        cwd: racine,
        encoding: 'utf8',
        timeout: 30_000,
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    );
  } catch (err) {
    return lire(err.stdout ?? '');
  }
}

function git(args, racine) {
  try {
    return execFileSync('git', args, { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/** Rassemble les entrées depuis le projet (rapports de check:lot, configuration, fichiers). */
/** Fichiers de parcours livrés avec le kit. */
const PARCOURS_DU_KIT = ['smoke.spec.ts', 'rgpd.spec.ts', 'serveur.spec.ts', 'supabase.spec.ts'];

export function collecter(racine = '.', { audit = true } = {}) {
  const pkg = lireJson(join(racine, 'package.json')) ?? {};
  const dossierA11y = join(racine, 'reports', 'accessibilite');
  const accessibilite = existsSync(dossierA11y)
    ? readdirSync(dossierA11y)
        .filter((f) => f.endsWith('.json'))
        .map((f) => lireJson(join(dossierA11y, f)))
        .filter(Boolean)
    : [];
  const resume = lireJson(join(racine, 'coverage', 'coverage-summary.json'));
  const mutation = lireJson(join(racine, 'reports', 'mutation', 'mutation.json'));
  let scoreMutation = null;
  if (mutation?.files) {
    const etats = Object.values(mutation.files).flatMap((f) => f.mutants.map((m) => m.status));
    const tues = etats.filter((s) => s === 'Killed' || s === 'Timeout').length;
    // Même calcul que Stryker : les mutants non couverts comptent comme survivants.
    const comptes = etats.filter((s) => s !== 'Ignored' && s !== 'CompileError' && s !== 'RuntimeError').length;
    // Une mesure antérieure au lot (plus d'un jour avant la mesure de sobriété) ne prouve rien sur ce lot.
    const fichierSob = join(racine, 'reports', 'sobriete.json');
    const reference = existsSync(fichierSob) ? statSync(fichierSob).mtimeMs : Date.now();
    const recente = statSync(join(racine, 'reports', 'mutation', 'mutation.json')).mtimeMs > reference - 86_400_000;
    scoreMutation = comptes && recente ? (100 * tues) / comptes : null;
  }
  let vulns = null;
  if (audit) {
    try {
      const windows = process.platform === 'win32';
      const sortie = execFileSync(windows ? 'npm.cmd' : 'npm', ['audit', '--json', '--omit=dev'], {
        shell: windows,
        cwd: racine,
        encoding: 'utf8',
        timeout: 30_000,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      vulns = JSON.parse(sortie).metadata?.vulnerabilities ?? null;
    } catch (err) {
      // npm audit sort en erreur quand il trouve des failles : sa sortie JSON reste lisible.
      try {
        vulns = JSON.parse(err.stdout ?? '').metadata?.vulnerabilities ?? null;
      } catch {
        vulns = null;
      }
    }
  }
  // Audit complet (outils compris) : les failles des outils de construction, hors dépendances livrées.
  let auditOutils = null;
  if (audit && vulns) {
    const tout = auditJson(racine, []);
    if (tout) auditOutils = Object.fromEntries(['critical', 'high'].map((g) => [g, Math.max(0, (tout[g] ?? 0) - (vulns[g] ?? 0))]));
  }
  const appFile = pkg.appFile ?? 'Application.html';
  const livre = join(racine, 'dist', appFile);
  const html = existsSync(livre) ? readFileSync(livre, 'utf8') : '';
  const csp = /http-equiv=["']Content-Security-Policy/i.test(html);
  const cspJoker = csp && /connect-src[^;"]*\*\.supabase\.co/i.test(html);
  const dossierE2e = join(racine, 'tests', 'e2e');
  let testsE2e = 0;
  if (existsSync(dossierE2e))
    // Parcours fournis par le kit (socle, serveur, Supabase, RGPD) exclus : ils ne prouvent rien sur les écrans de l'application.
    for (const f of readdirSync(dossierE2e).filter((x) => x.endsWith('.spec.ts') && !PARCOURS_DU_KIT.includes(x)))
      testsE2e += (readFileSync(join(dossierE2e, f), 'utf8').match(/\btest\(/g) ?? []).length;
  // Relecture comptée seulement si elle est acceptée, déclarée indépendante et nomme le diff relu (gabarit de RELECTURE.md).
  const dossierRelectures = join(racine, 'plan', 'relectures');
  const relectures = existsSync(dossierRelectures)
    ? readdirSync(dossierRelectures)
        .filter((f) => f.endsWith('.md') && f !== 'README.md')
        .map((f) => readFileSync(join(dossierRelectures, f), 'utf8'))
        .filter(
          (t) =>
            /^[\s*_]*Verdict\s*:\s*lot accepté\s*\.?[\s*_]*$/im.test(t) &&
            /indépendante\s*:\s*oui\s*$/im.test(t) &&
            /Diff\s*:\s*[^\s<>]+\.\.[^\s<>]+/i.test(t),
        ).length
    : 0;
  // Versions figées : versions exactes, verrou présent et cohérent avec package.json, paquets du registre npm avec empreinte.
  const toutes = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  // Verrou cohérent : les versions qu'il installe pour les dépendances directes sont celles de package.json.
  const verrou = lireJson(join(racine, 'package-lock.json'));
  const racineVerrou = verrou?.packages?.[''] ?? {};
  const attenduVerrou = { ...(racineVerrou.dependencies ?? {}), ...(racineVerrou.devDependencies ?? {}) };
  const versions = {
    inexactes: Object.entries(toutes)
      .filter(([, v]) => !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(String(v)))
      .map(([n, v]) => `${n}@${v}`),
    verrou: existsSync(join(racine, 'package-lock.json')),
    // Provenance et intégrité de tous les paquets du verrou (dépendances indirectes comprises).
    verrouIntegre:
      !!verrou &&
      Object.entries(verrou.packages ?? {})
        .filter(([cle, p]) => cle !== '' && !p.link)
        .every(([, p]) => typeof p.integrity === 'string' && String(p.resolved ?? '').startsWith('https://registry.npmjs.org/')),
    verrouCoherent:
      !!verrou &&
      Object.entries(toutes).every(
        ([n, v]) => attenduVerrou[n] === v && verrou.packages?.[`node_modules/${n}`]?.version === String(v).replace(/^npm:[^@]+@/, ''),
      ),
  };
  return {
    date: new Date().toISOString(),
    commit: git(['rev-parse', '--short', 'HEAD'], racine) || 'inconnu',
    modifsNonCommitees: git(['status', '--porcelain', '--untracked-files=no'], racine) !== '',
    application: nomApplication(racine),
    variante: detecterVariante(racine, pkg.variante),
    pkg,
    conformite: lireJson(join(racine, FICHIER_CONFIG)),
    sobriete: lireJson(join(racine, 'reports', 'sobriete.json')),
    accessibilite,
    couverture: typeof resume?.total?.lines?.pct === 'number' ? resume.total.lines.pct : null,
    couvertureVide: resume?.total?.lines?.total === 0,
    etapes: etapesProuvees(racine),
    clavier: lireJson(join(racine, 'reports', 'clavier.json')),
    mobile: lireJson(join(racine, 'reports', 'mobile.json')),
    versions,
    auditOutils,
    mutation: scoreMutation,
    audit: vulns,
    csp,
    cspJoker,
    // Fichier nommé d'après les droits, ou tests de modules dont un titre parle de droits (ex. « matrice des droits »).
    testsDroits: compterTests(
      racine,
      /(^|[/._-])(permissions?|droits?|roles?|acces)([/._-]|$)/i,
      ['src/modules'],
      // « droits » seul est ambigu (droits de mutation, droits d'auteur) : il faut un contexte d'accès.
      // Drapeau u et frontières par lettres Unicode : « refusé », « autorisé » se terminent bien (\b ne voit pas « é »).
      /\b(describe|it|test)(\.each\([^)]*\))?\(\s*[`'"][^`'"]*(?<![\p{L}\d])((permissions?|r[ôo]les?|(non[ -])?autoris[ée]e?s?|interdite?s?|refus[ée]e?s?)|droits? (d['’]acc[eè]s|insuffisants?|par r[ôo]les?|(des?|du) (l['’])?(utilisateurs?|administrateurs?|lecteurs?|gestionnaires?|contributeurs?))|matrice des droits)(?![\p{L}\d])/iu,
    ),
    // Tests du serveur écrits pour l'application, hors ceux livrés par la variante V2.
    testsServeur: compterTests(racine, /^server\/(?!(app|contrat|importer|integration|fichiers|base|droits)\.test\.ts$).+\.test\.ts$/, [
      'server',
    ]),
    testsPurge: compterTests(racine, /(^|[/._-])(purge|conservation)([/._-]|$)/i),
    testsE2e,
    relectures,
    precedent: lireJson(join(racine, RAPPORT)),
    rgaa: collecterRgaa(racine),
    // Validations manuelles au format de Vigie (déclarées, jamais prouvées).
    validations: blocValidations(racine, nomApplication(racine)),
  };
}

/** Bilan de l'audit RGAA (null sans référentiel : application antérieure à la v15). */
function collecterRgaa(racine) {
  try {
    const ref = lireReferentielRgaa(racine);
    if (!ref) return null;
    const audit = fusionnerAuditRgaa(lireJson(join(racine, FICHIER_AUDIT_RGAA)), ref);
    // Saisie invalide : pas de bilan plutôt qu'un taux faux (conformite --verifier la signale).
    return erreursAuditRgaa(audit, ref).length ? null : bilanRgaa(audit, ref);
  } catch {
    return null;
  }
}

/** Copie le rapport dans le module qualité (s'il est installé), avec la version livrée. */
export function integrer(racine = '.') {
  if (!existsSync(join(racine, MODULE))) return 'absent';
  const rapport = lireJson(join(racine, RAPPORT));
  const cible = join(racine, RAPPORT_INTEGRE);
  mkdirSync(join(racine, MODULE, 'data'), { recursive: true });
  if (!rapport) {
    writeFileSync(cible, 'null\n');
    return 'vide';
  }
  // Les validations manuelles (noms des valideurs) ne partent pas dans le fichier livré : elles restent dans le dépôt.
  const integre = {
    ...rapport,
    versionLivree: git(['rev-parse', '--short', 'HEAD'], racine) || 'inconnu',
    livreAvecModifs: git(['status', '--porcelain', '--untracked-files=no'], racine) !== '',
  };
  delete integre.validations;
  writeFileSync(cible, `${JSON.stringify(integre, null, 2)}\n`);
  return 'integre';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--integrer')) {
    const etat = integrer();
    if (etat !== 'absent')
      console.log(
        `[rapport-qualite] rapport ${etat === 'integre' ? 'intégré' : 'absent : écran « pas encore de mesure »'} (${RAPPORT_INTEGRE})`,
      );
  } else {
    // npm fixe npm_lifecycle_event au nom du script : seul un rapport produit à la fin de check:lot vaut preuve.
    const origine = process.env.npm_lifecycle_event === 'check:lot' ? 'check:lot' : 'manuel';
    const rapport = construireRapport({ ...collecter('.', { audit: !process.argv.includes('--sans-audit') }), origine });
    mkdirSync('reports', { recursive: true });
    writeFileSync(RAPPORT, `${JSON.stringify(rapport, null, 2)}\n`);
    const n = rapport.domaines.flatMap((d) => d.controles);
    console.log(
      `[rapport-qualite] ${RAPPORT} : ${n.length} contrôles, ${n.filter((x) => x.statut === 'nonconforme').length} non conforme(s), ${n.filter((x) => x.statut === 'ameliorer').length} à améliorer.`,
    );
  }
}
