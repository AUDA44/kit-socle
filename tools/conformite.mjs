// Documents de conformité (D6) générés à partir de src/conformite.json et de la variante :
//   docs/conformite/REGISTRE-RGPD.md              fiche du registre des traitements (brouillon pour le DPO)
//   docs/conformite/DECLARATION-ACCESSIBILITE.md  déclaration d'accessibilité (modèle RGAA, à compléter après audit)
//   docs/conformite/GRILLE-RGAA.md                grille d'audit RGAA 4.1.2 (106 critères, statuts de RGAA-AUDIT.json, taux)
//   docs/conformite/RGAA-AUDIT.json               statut de chaque critère, saisi par l'auditeur ; créé s'il manque, jamais écrasé
//                                                 (critères manquants ajoutés « à tester », statuts saisis conservés)
//   docs/conformite/RGESN.md                      auto-évaluation d'écoconception (RGESN 2024)
//   docs/conformite/FICHE-RSE.md                  synthèse RSE (RGPD, accessibilité, écoconception mesurée, hébergement,
//                                                 répartition des tâches entre modèles) : régénérée à chaque check:lot
//                                                 (mesures de reports/sobriete.json), donc hors de la vérification d'à-jour
// npm run conformite              → (re)génère les documents
// npm run conformite -- --verifier → échoue si src/conformite.json est invalide ou si un document n'est pas à jour (check:lot)
// npm run conformite -- --strict   → en plus, échoue s'il reste des valeurs « à confirmer » (finition, avant mise en service)
// npm run conformite -- --verifier --fiche-rse → vérifie, puis réécrit la fiche RSE avec les dernières mesures (check:lot)
// node tools/conformite.mjs --fiche-rse-seule  → réécrit seulement la fiche RSE (appelé par le test de sobriété)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path/posix'; // chemins avec « / » partout : ils sont comparés et écrits dans les documents, même sous Windows
import { estPrincipal } from './principal.mjs';

export const FICHIER_CONFIG = 'src/conformite.json';
export const DOSSIER = 'docs/conformite';
export const REFERENTIEL_RGAA = 'config/rgaa-4.1.2.json';
export const FICHIER_AUDIT_RGAA = 'docs/conformite/RGAA-AUDIT.json';
export const STATUTS_RGAA = ['conforme', 'non-conforme', 'non-applicable', 'a-tester'];
const LIBELLES_STATUT_RGAA = {
  conforme: 'Conforme',
  'non-conforme': 'Non conforme',
  'non-applicable': 'Non applicable',
  'a-tester': 'À tester',
};
const PERSONNES = ['aucune', 'collaborateurs', 'externes', 'collaborateurs et externes'];

/** Erreurs de structure de la configuration (même contrat que src/core/conformite/config.ts). */
export function erreursConfig(c) {
  const e = [];
  const texte = (v, chemin) => (typeof v === 'string' && v.trim() ? null : `${chemin} : texte obligatoire`);
  const mois = (v, chemin) => (Number.isInteger(v) && v >= 1 && v <= 120 ? null : `${chemin} : nombre entier de mois entre 1 et 120`);
  if (!c || typeof c !== 'object') return ['racine : objet attendu'];
  if (c.version !== 1) e.push('version : 1 attendu');
  const d = c.donneesPersonnelles ?? {};
  if (!PERSONNES.includes(d.personnes)) e.push(`donneesPersonnelles.personnes : une valeur parmi ${PERSONNES.join(', ')}`);
  if (!Array.isArray(d.categories) || d.categories.some((x) => typeof x !== 'string' || !x.trim()))
    e.push('donneesPersonnelles.categories : liste de textes');
  e.push(texte(d.finalite, 'donneesPersonnelles.finalite'), texte(d.baseLegale, 'donneesPersonnelles.baseLegale'));
  if (typeof d.donneesSensibles !== 'boolean') e.push('donneesPersonnelles.donneesSensibles : true ou false');
  const k = c.conservation ?? {};
  e.push(mois(k.journalMois, 'conservation.journalMois'), mois(k.comptesInactifsMois, 'conservation.comptesInactifsMois'));
  const p = c.contacts ?? {};
  for (const champ of ['responsableTraitement', 'dpo', 'referentAccessibilite']) e.push(texte(p[champ], `contacts.${champ}`));
  if (c.servicesExternes !== undefined) {
    if (!Array.isArray(c.servicesExternes)) e.push('servicesExternes : liste attendue (champ facultatif)');
    else
      c.servicesExternes.forEach((s, i) => {
        if (!s || typeof s !== 'object') return e.push(`servicesExternes[${i}] : objet attendu`);
        for (const champ of CHAMPS_SERVICE) e.push(texte(s[champ], `servicesExternes[${i}].${champ}`));
      });
  }
  return e.filter(Boolean);
}

/**
 * Champ facultatif « servicesExternes » de src/conformite.json : destinataires et sous-traitants hors de l'entreprise
 * (ex. fournisseur d'IA appelé depuis le navigateur). Absent ou vide : documents inchangés (aucun service externe).
 *   nom        service et adresse contactée
 *   role       qualité (sous-traitant, destinataire) et usage
 *   donnees    données transmises
 *   condition  quand le service est contacté (activation, action de l'utilisateur)
 *   transfert  localisation et transfert hors de l'Union européenne
 *   garanties  contrat, clauses, durée de conservation chez le fournisseur
 */
export const CHAMPS_SERVICE = ['nom', 'role', 'donnees', 'condition', 'transfert', 'garanties'];
/** Texte saisi à la main, repris dans plusieurs documents : ni saut de ligne, ni balise. */
const sansBalise = (v) =>
  typeof v === 'string'
    ? v
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\s*\n\s*/g, ' ')
    : v;
const servicesDe = (c) =>
  (Array.isArray(c.servicesExternes) ? c.servicesExternes : []).map((s) =>
    Object.fromEntries(Object.entries(s ?? {}).map(([k, v]) => [k, sansBalise(v)])),
  );

const aConfirmer = (v) => typeof v === 'string' && v.toLowerCase().includes('à confirmer');

/** Champs encore « à confirmer ». */
export function champsAConfirmer(c) {
  const champs = [
    ['donneesPersonnelles.finalite', c.donneesPersonnelles.finalite],
    ['donneesPersonnelles.baseLegale', c.donneesPersonnelles.baseLegale],
    ['contacts.responsableTraitement', c.contacts.responsableTraitement],
    ['contacts.dpo', c.contacts.dpo],
    ['contacts.referentAccessibilite', c.contacts.referentAccessibilite],
    ...c.donneesPersonnelles.categories.map((v, i) => [`donneesPersonnelles.categories[${i}]`, v]),
    ...servicesDe(c).flatMap((s, i) => CHAMPS_SERVICE.map((k) => [`servicesExternes[${i}].${k}`, s[k]])),
  ];
  return champs.filter(([, v]) => aConfirmer(v)).map(([chemin]) => chemin);
}

/** Variante : champ « variante » de package.json (écrit par appliquer-variante), sinon d'après les dossiers présents. */
export function detecterVariante(racine = '.', variante = undefined) {
  if (typeof variante === 'string' && /^v[123]$/i.test(variante)) return variante.toUpperCase();
  if (existsSync(join(racine, 'supabase', 'migrations'))) return 'V3';
  if (existsSync(join(racine, 'server'))) return 'V2';
  return 'V1';
}

const HEBERGEMENT = {
  V1: {
    lieu: 'Dossier partagé du réseau de l’entreprise (fichiers JSON) ; aucun serveur, aucun service externe.',
    transfert: 'Aucun : les données restent sur le réseau de l’entreprise.',
    securite: [
      'Mots de passe hachés (PBKDF2-SHA256), jamais stockés en clair',
      'Accès au dossier limité par les droits du partage réseau (à régler par la DSI) : c’est la vraie protection des données',
      'Droits par rôle et par projet dans l’application (contrôlés par le navigateur)',
      'Journal des modifications et purges réservés aux administrateurs dans l’application ; une personne ayant accès au dossier peut toutefois modifier les fichiers directement (traçabilité non garantie hors application)',
    ],
    destinataires:
      'Toute personne qui a accès au dossier partagé (droits réseau, à restreindre par la DSI) ; dans l’application, selon le rôle et les projets',
    tiers: 'Aucun service tiers, aucun traceur (politique de sécurité du contenu, CSP)',
    lieuAvecServices: 'Dossier partagé du réseau de l’entreprise (fichiers JSON) ; aucun serveur.',
    transfertInterne: 'Données de l’application : aucun, elles restent sur le réseau de l’entreprise.',
    tiersAvecServices: 'Aucun traceur ; connexions limitées par la politique de sécurité du contenu (CSP) aux seuls services externes',
    sauvegardes: 'Sauvegarde du partage réseau par la DSI (hors application).',
  },
  V2: {
    lieu: 'Serveur interne de l’entreprise (Node.js, base SQLite).',
    transfert: 'Aucun : les données restent sur le serveur interne.',
    securite: [
      'Mots de passe hachés (PBKDF2-SHA256) ; les empreintes ne sont envoyées qu’aux administrateurs',
      'Sessions par jeton (12 h), écritures vérifiées par le serveur selon le rôle et le projet',
      'Blocage temporaire après 5 échecs de connexion',
    ],
    destinataires:
      'Tout utilisateur connecté peut lire les données de l’application ; les écritures dépendent du rôle et du projet ; administrateurs',
    tiers: 'Aucun service tiers, aucun traceur (politique de sécurité du contenu, CSP) ; seul le serveur interne est contacté',
    transfertInterne: 'Données de l’application : aucun, elles restent sur le serveur interne.',
    tiersAvecServices:
      'Aucun traceur ; connexions limitées par la politique de sécurité du contenu (CSP) au serveur interne et aux seuls services externes',
    sauvegardes: 'Copie quotidienne de la base, les 14 dernières conservées (SAUVEGARDES_CONSERVEES).',
  },
  V3: {
    lieu: 'Supabase (PostgreSQL) : région de l’Union européenne à choisir à la création du projet ; site statique (Vercel ou Netlify).',
    transfert: 'À vérifier avec le DPO : sous-traitants Supabase et hébergeur du site, région, clauses contractuelles.',
    securite: [
      'Authentification Supabase, mots de passe gérés par Supabase Auth',
      'Sécurité par ligne (RLS) : chaque lecture et écriture est vérifiée par la base',
      'Aucune clé « service_role » dans le navigateur',
    ],
    destinataires: 'Utilisateurs selon leur rôle et leurs projets (vérifié par la base) ; administrateurs ; sous-traitants d’hébergement',
    tiers: 'Seuls Supabase et l’hébergeur du site sont contactés (politique de sécurité du contenu, CSP) ; aucun traceur',
    tiersAvecServices:
      'Aucun traceur ; connexions limitées par la politique de sécurité du contenu (CSP) à Supabase, à l’hébergeur du site et aux seuls services externes',
    sauvegardes: 'Sauvegardes du projet Supabase selon l’offre souscrite (à préciser).',
  },
};

/** Hébergement, transferts, destinataires et services tiers, complétés par les services externes déclarés. */
export function exposition(c, variante) {
  const h = HEBERGEMENT[variante];
  const services = servicesDe(c);
  if (!services.length) return { ...h, services };
  const noms = services.map((s) => s.nom).join(' ; ');
  return {
    ...h,
    services,
    lieu: h.lieuAvecServices ?? h.lieu,
    transfert: `${h.transfertInterne ?? h.transfert} Services externes : ${services.map((s) => `${s.nom} : ${s.transfert}`).join(' ; ')}`,
    destinataires: `${h.destinataires} ; services externes (voir « Services externes et sous-traitants ») : ${services.map((s) => `${s.nom} (${s.role} ; ${s.condition})`).join(' ; ')}`,
    tiers: `${h.tiersAvecServices} déclarés ci-dessus (${noms})`,
  };
}

const cellule = (v) => String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const tableau = (lignes) =>
  ['| Rubrique | Contenu |', '|---|---|', ...lignes.map(([a, b]) => `| ${cellule(a)} | ${cellule(b)} |`)].join('\n');
const ENTETE = (titre, but) =>
  `# ${titre}\n\n> Généré par \`npm run conformite\` à partir de \`src/conformite.json\` : ne pas modifier à la main. ${but}\n`;

const tableauServices = (services) =>
  services.length
    ? `
## Services externes et sous-traitants

| Service | Qualité et usage | Données transmises | Quand | Localisation et transferts | Garanties |
|---|---|---|---|---|---|
${services.map((s) => `| ${CHAMPS_SERVICE.map((k) => cellule(s[k])).join(' | ')} |`).join('\n')}
`
    : '';

export function registre(c, variante, application) {
  const d = c.donneesPersonnelles;
  const h = exposition(c, variante);
  if (d.personnes === 'aucune') {
    return `${ENTETE('Registre des traitements (RGPD)', 'Brouillon à valider par le DPO.')}
L’application **${application}** ne traite aucune donnée personnelle d’après le cadrage (D6). Les comptes de connexion restent des données personnelles : si l’application a des comptes nominatifs, corriger \`donneesPersonnelles.personnes\`.
${tableauServices(h.services)}`;
  }
  return `${ENTETE('Registre des traitements (RGPD) — fiche du traitement', 'Brouillon à valider par le DPO avant la mise en service.')}
${tableau([
  ['Traitement', application],
  ['Responsable du traitement', c.contacts.responsableTraitement],
  ['Délégué à la protection des données', c.contacts.dpo],
  ['Finalité', d.finalite],
  ['Base légale', d.baseLegale],
  ['Personnes concernées', d.personnes],
  ['Catégories de données', d.categories.join(' ; ')],
  ['Données sensibles (article 9)', d.donneesSensibles ? 'OUI : analyse d’impact (AIPD) obligatoire avant la mise en service' : 'Non'],
  ['Destinataires', h.destinataires],
  ['Hébergement', h.lieu],
  ['Transferts hors de l’Union européenne', h.transfert],
])}
${tableauServices(h.services)}
## Durées de conservation

| Données | Durée |
|---|---|
| Journal des actions | ${c.conservation.journalMois} mois, puis suppression par un administrateur de tous les projets (Administration › Données personnelles) |
| Comptes désactivés | Signalés à l’administrateur après ${c.conservation.comptesInactifsMois} mois sans connexion, pour suppression |
| Fiches d’annuaire | Durée d’utilisation du projet ; supprimées avec le projet (purge) ou à la demande |
| Copies de sécurité de l’application | 50 dernières versions de chaque fichier ; instantanés : 14 quotidiens, 8 hebdomadaires, 12 mensuels (environ un an) |
| Sauvegardes de l’hébergement | ${h.sauvegardes} |

## Mesures de sécurité

${[...h.securite, 'Journal des actions (qui a modifié quoi, et quand) ; ses fichiers ne sont supprimés que par un administrateur', h.tiers, 'Détection de secrets dans le code avant chaque commit'].map((m) => `- ${m}`).join('\n')}

## Droits des personnes

| Droit | Comment |
|---|---|
| Information | Mention « Vos données personnelles » sur l’écran de connexion |
| Accès, portabilité | Administration › Données personnelles › « Exporter (JSON) » : compte, fiche d’annuaire, données des modules, journal la concernant ; ses actions sur d’autres objets sans leur contenu (article 15-4) |
| Rectification | Modification du compte (onglet Utilisateurs) ou de la fiche d’annuaire |
| Effacement | Suppression du compte et de la fiche d’annuaire ; le journal la concernant suit la durée de conservation ci-dessus |
| Opposition, limitation | Demande au responsable du traitement (${c.contacts.responsableTraitement}) |

## Analyse d’impact (AIPD)

${d.donneesSensibles ? '**Obligatoire** : l’application traite des données sensibles. À réaliser avec le DPO avant la mise en service.' : 'Non requise a priori (pas de données sensibles, pas de surveillance systématique). À confirmer avec le DPO.'}
`;
}

/** Référentiel RGAA du kit (null s'il manque : application antérieure à la v15). */
export function lireReferentielRgaa(racine = '.') {
  const chemin = join(racine, REFERENTIEL_RGAA);
  if (!existsSync(chemin)) return null;
  return JSON.parse(readFileSync(chemin, 'utf8'));
}

/** Liste à plat des 106 critères : { numero, titre, tests, theme }. */
export function criteresRgaa(ref) {
  return ref.themes.flatMap((t) => t.criteres.map((c) => ({ ...c, theme: t.nom })));
}

/** Audit vierge : tous les critères « à tester ». */
export function auditRgaaInitial(ref) {
  return {
    version: 1,
    referentiel: ref.referentiel,
    perimetre: 'Écrans audités : à confirmer (échantillon représentatif de l’application)',
    auditeur: 'à confirmer',
    // true seulement pour un audit réalisé par un organisme externe : sinon, la déclaration reste une auto-évaluation.
    externe: false,
    date: null,
    criteres: Object.fromEntries(criteresRgaa(ref).map((c) => [c.numero, { statut: 'a-tester', commentaire: '' }])),
  };
}

/** Complète un audit existant avec les critères manquants ; conserve les statuts et commentaires déjà saisis. */
export function fusionnerAuditRgaa(existant, ref) {
  const base = auditRgaaInitial(ref);
  if (!existant || typeof existant !== 'object') return base;
  const criteres = {};
  for (const n of Object.keys(base.criteres)) {
    const e = existant.criteres?.[n];
    criteres[n] =
      e && typeof e === 'object' ? { ...e, statut: e.statut ?? 'a-tester', commentaire: e.commentaire ?? '' } : base.criteres[n];
  }
  return { ...base, ...existant, version: 1, referentiel: ref.referentiel, criteres };
}

/** Erreurs de saisie de l'audit (statut inconnu, critère absent du référentiel). */
export function erreursAuditRgaa(audit, ref) {
  const e = [];
  const connus = new Set(criteresRgaa(ref).map((c) => c.numero));
  for (const [n, v] of Object.entries(audit?.criteres ?? {})) {
    if (!connus.has(n)) e.push(`critère ${n} : inconnu du ${ref.referentiel}`);
    else if (!STATUTS_RGAA.includes(v?.statut)) e.push(`critère ${n} : statut « ${v?.statut} » (attendu : ${STATUTS_RGAA.join(', ')})`);
    else if (v.commentaire !== undefined && typeof v.commentaire !== 'string') e.push(`critère ${n} : le commentaire doit être un texte`);
    else if (v.auteur !== undefined && typeof v.auteur !== 'string') e.push(`critère ${n} : l’auteur doit être un texte`);
    else if (v.date !== undefined && !(typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date)))
      e.push(`critère ${n} : la date doit être au format AAAA-MM-JJ`);
    else if (v.preuve !== undefined && typeof v.preuve !== 'string') e.push(`critère ${n} : la preuve doit être un texte`);
  }
  return e;
}

/** Bilan de l'audit : comptes, taux de conformité (méthode RGAA : conformes / (conformes + non conformes)), état. */
export function bilanRgaa(audit, ref) {
  const criteres = criteresRgaa(ref);
  const statut = (n) => audit?.criteres?.[n]?.statut ?? 'a-tester';
  const compte = (s) => criteres.filter((c) => statut(c.numero) === s).length;
  const conformes = compte('conforme');
  const nonConformes = compte('non-conforme');
  const taux = conformes + nonConformes ? Math.round((1000 * conformes) / (conformes + nonConformes)) / 10 : null;
  const aTester = compte('a-tester');
  return {
    referentiel: ref.referentiel,
    total: criteres.length,
    conformes,
    nonConformes,
    nonApplicables: compte('non-applicable'),
    aTester,
    taux,
    etat: aTester ? 'en-cours' : taux === 100 ? 'totalement' : taux !== null && taux >= 50 ? 'partiellement' : 'non-conforme',
    nonConformites: criteres
      .filter((c) => statut(c.numero) === 'non-conforme')
      .map((c) => ({ numero: c.numero, titre: c.titre, commentaire: String(audit?.criteres?.[c.numero]?.commentaire ?? '') })),
  };
}

const LIBELLES_ETAT_RGAA = {
  'en-cours': 'audit en cours',
  totalement: 'totalement conforme',
  partiellement: 'partiellement conforme',
  'non-conforme': 'non conforme',
};
const pctRgaa = (t) => (t === null ? '—' : `${String(t).replace('.', ',')} %`);
// Texte saisi (commentaires d'audit) : une seule ligne, aucun HTML ni tableau cassé.
const celluleMd = (t) =>
  String(t ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '\\|')
    .replace(/\s*\n\s*/g, ' ');

export function declaration(c, application, rgaa = null) {
  return `${ENTETE('Déclaration d’accessibilité', 'Modèle du RGAA : l’état de conformité se remplit après un audit humain.')}
${c.contacts.responsableTraitement} s’engage à rendre l’application **${application}** accessible, conformément à l’article 47 de la loi n° 2005-102 du 11 février 2005 si l’organisme y est soumis (à confirmer par le juriste ou le DPO).

Date d’établissement : à compléter (date de l’audit). Schéma pluriannuel et plan d’action : à compléter.

## État de conformité

${
  rgaa && !rgaa.bilan.aTester && rgaa.audit?.externe === true
    ? `**${application}** est **${LIBELLES_ETAT_RGAA[rgaa.bilan.etat]}** avec le ${rgaa.bilan.referentiel} : ${pctRgaa(rgaa.bilan.taux)} des critères applicables sont respectés (${rgaa.bilan.conformes} conformes, ${rgaa.bilan.nonConformes} non conformes, ${rgaa.bilan.nonApplicables} non applicables). Audit externe réalisé par ${celluleMd(rgaa.audit?.auditeur ?? 'à confirmer')}. Source : \`docs/conformite/RGAA-AUDIT.json\`.`
    : rgaa && !rgaa.bilan.aTester
      ? `**Auto-évaluation** : ${pctRgaa(rgaa.bilan.taux)} des critères applicables du ${rgaa.bilan.referentiel} sont respectés (${rgaa.bilan.conformes} conformes, ${rgaa.bilan.nonConformes} non conformes, ${rgaa.bilan.nonApplicables} non applicables ; évaluation : ${celluleMd(rgaa.audit?.auditeur ?? 'à confirmer')}). L’état de conformité (totalement, partiellement ou non conforme) ne se déclare qu’après un audit réalisé par un organisme externe : indiquer alors \`"externe": true\` et l’organisme (\`auditeur\`) dans \`docs/conformite/RGAA-AUDIT.json\`.`
      : `**Non évaluée** tant que l’audit RGAA n’est pas terminé${rgaa ? ` (${rgaa.bilan.total - rgaa.bilan.aTester} critères évalués sur ${rgaa.bilan.total}, à compléter dans \`docs/conformite/RGAA-AUDIT.json\`)` : ''}. L’état (totalement, partiellement ou non conforme) et le taux s’écrivent ici automatiquement une fois tous les critères évalués.`
}

## Contrôles déjà réalisés à chaque fin de lot

| Contrôle | Portée |
|---|---|
| Tests automatiques WCAG 2.2 A et AA (axe-core) | Écrans déclarés par les modules (onglets compris ; hors écrans de connexion et de démarrage) en thème classique clair et glassy sombre ; accueil en clair et en sombre dans les thèmes principaux, et dans chaque thème en finition ou quand un thème change ; palette de commandes et fenêtre de formulaire ouvertes, formulaire en erreur ; aucune violation grave ou critique tolérée |
| Navigation au clavier | Mêmes écrans : lien d’évitement, focus visible (contour d’au moins 3:1 avec le fond), aucun piège, aucun tabindex positif, contenu atteignable sans souris ; focus et boutons visibles en mode couleurs forcées |
| Préférences d’affichage | Thème à fort contraste, mode sombre, réduction des animations |

## Contenus non accessibles

${
  rgaa && rgaa.bilan.nonConformites.length
    ? `Non-conformités relevées par l’audit :\n\n${rgaa.bilan.nonConformites.map((n) => `- Critère ${n.numero} : ${celluleMd(n.titre)}${n.commentaire ? ` (${celluleMd(n.commentaire)})` : ''}`).join('\n')}\n\nDérogations et contenus non soumis : à compléter.`
    : 'À compléter après l’audit (non-conformités, dérogations, contenus non soumis).'
}

## Établissement de cette déclaration

- Technologies : HTML, CSS, JavaScript (React).
- Environnement de test : Chromium (Playwright) ; à compléter par les lecteurs d’écran utilisés lors de l’audit (NVDA, JAWS).
- Outils : axe-core, grille de vérification manuelle \`docs/conformite/GRILLE-RGAA.md\`.

## Retour d’information et contact

Pour signaler un défaut d’accessibilité ou obtenir un contenu sous une autre forme : ${c.contacts.referentAccessibilite}.

## Voies de recours

Si vous n’obtenez pas de réponse rapide, vous pouvez saisir le Défenseur des droits (formulaire en ligne, délégué de votre région ou courrier gratuit : Défenseur des droits, Libre réponse 71120, 75342 Paris CEDEX 07).
`;
}

function couvertureAutomatique() {
  const lignes = [
    ['Images', 'Chaque image porteuse d’information a une alternative pertinente ; les images décoratives sont ignorées', 'manuel'],
    ['Couleurs', 'Aucune information n’est donnée par la couleur seule (statuts, alertes, graphiques)', 'manuel'],
    ['Couleurs', 'Contrastes du texte et des composants', 'automatique (axe-core)'],
    ['Tableaux', 'En-têtes de colonnes déclarés ; tableaux complexes résumés', 'socle (Table) + manuel'],
    ['Liens', 'Intitulé explicite hors contexte (pas de « cliquez ici »)', 'manuel'],
    ['Scripts', 'Composants (menus, onglets, fenêtres, listes déroulantes) utilisables au lecteur d’écran', 'socle + manuel (NVDA)'],
    ['Scripts', 'Messages de statut annoncés (enregistrement, erreur) sans déplacer le focus', 'socle (Toast) + manuel'],
    ['Éléments obligatoires', 'Titre de page pertinent, langue « fr » déclarée', 'socle'],
    ['Structuration', 'Hiérarchie de titres cohérente sur chaque écran ; zones (en-tête, navigation, contenu)', 'manuel'],
    ['Présentation', 'Lisible et utilisable à 200 % de zoom et sur 320 px de large', 'manuel'],
    ['Présentation', 'Focus visible sur chaque élément atteint au clavier', 'automatique (test clavier)'],
    ['Formulaires', 'Chaque champ a une étiquette visible ; champs obligatoires signalés', 'automatique (axe-core) + manuel'],
    ['Formulaires', 'Erreurs expliquées en texte, près du champ, avec une suggestion de correction', 'manuel'],
    ['Navigation', 'Ordre de tabulation logique ; aucun piège au clavier', 'automatique (test clavier) + manuel'],
    ['Navigation', 'Deux moyens d’accéder aux écrans (menu, recherche ou palette de commandes)', 'socle'],
    ['Consultation', 'Pas de limite de temps sans prévenir ; animations réductibles', 'socle'],
    ['Consultation', 'Documents téléchargés (Excel) structurés : en-têtes, onglets nommés', 'manuel'],
    [
      'Écrans hors coquille',
      'Écrans de connexion, de démarrage et de premier administrateur : toute la grille ci-dessus',
      'manuel (non couverts par les tests automatiques)',
    ],
  ];
  return `| Thème RGAA | Vérification | Couverture |
|---|---|---|
${lignes.map(([t, v, k]) => `| ${t} | ${v} | ${k} |`).join('\n')}`;
}

/** Grille d'audit : bilan, couverture des tests automatiques, puis les 106 critères avec leur statut. */
export function grille(rgaa = null) {
  if (!rgaa)
    return `# Grille RGAA — vérifications manuelles

> Généré par \`npm run conformite\`. Référentiel \`${REFERENTIEL_RGAA}\` absent : seule la couverture par thème est disponible.

${couvertureAutomatique()}
`;
  const { ref, audit, bilan } = rgaa;
  return `# Grille d’audit RGAA 4.1.2

> Généré par \`npm run conformite\` à partir de \`${FICHIER_AUDIT_RGAA}\` (statuts saisis par l’auditeur : ${STATUTS_RGAA.join(', ')}) et du référentiel \`${REFERENTIEL_RGAA}\` (${ref.source}, ${ref.licence}). Les tests détaillés de chaque critère sont dans le référentiel. Ne pas modifier ce fichier : modifier les statuts dans \`RGAA-AUDIT.json\`, puis relancer \`npm run conformite\`.

## Bilan

| Indicateur | Valeur |
|---|---|
| Critères évalués | ${bilan.total - bilan.aTester} / ${bilan.total} |
| Conformes · non conformes · non applicables · à tester | ${bilan.conformes} · ${bilan.nonConformes} · ${bilan.nonApplicables} · ${bilan.aTester} |
| Taux de conformité (conformes / applicables évalués) | ${pctRgaa(bilan.taux)} |
| État | ${LIBELLES_ETAT_RGAA[bilan.etat]} |
| Périmètre | ${celluleMd(audit.perimetre)} |
| Auditeur · date | ${celluleMd(audit.auditeur)} · ${celluleMd(audit.date ?? 'à compléter')} |

## Ce que couvrent déjà les tests automatiques

${couvertureAutomatique()}

## Critères

${ref.themes
  .map(
    (t) => `### ${t.numero}. ${t.nom}

| Critère | Intitulé | Tests | Statut | Commentaire |
|---|---|---|---|---|
${t.criteres
  .map((c) => {
    const v = audit.criteres[c.numero] ?? { statut: 'a-tester', commentaire: '' };
    return `| ${c.numero} | ${celluleMd(c.titre)} | ${c.tests.length} | ${LIBELLES_STATUT_RGAA[v.statut] ?? v.statut} | ${celluleMd(v.commentaire)} |`;
  })
  .join('\n')}`,
  )
  .join('\n\n')}
`;
}

export function rgesn(variante, budgetMo, sobriete = SOBRIETE_DEFAUT, services = []) {
  const lignes = [
    ['Stratégie', 'Besoin et fonctionnalités cadrés et priorisés avant de construire (cadrage, lots)', 'satisfait par la méthode'],
    ['Spécifications', 'Fonctionne sur les navigateurs récents du parc (Edge, Chrome), sans plugin', 'satisfait'],
    [
      'Architecture',
      variante === 'V1'
        ? 'Aucun serveur : un fichier HTML ouvert depuis un dossier partagé'
        : variante === 'V2'
          ? 'Un serveur interne léger (Node.js, SQLite)'
          : 'Base gérée (Supabase) et site statique',
      'satisfait',
    ],
    [
      'Expérience utilisateur',
      `Mode sombre, réduction des animations, mode sobre (sans décors animés, surfaces opaques) ${sobriete.mode === 'sobre' ? 'par défaut (D7)' : 'disponible pour l’administrateur (D7)'}`,
      'satisfait',
    ],
    ['Expérience utilisateur', 'Pas de lecture automatique de vidéo ni de défilement infini', 'satisfait par le socle'],
    ['Contenus', 'Logo réduit (320 px de haut au plus) ; pas de médias lourds', 'satisfait par le socle'],
    ['Frontend', `Poids du fichier livré limité à ${budgetMo} Mo, vérifié à chaque fin de lot (\`npm run budget\`)`, 'satisfait'],
    [
      'Frontend',
      `Chaque écran déclaré mesuré à chaque fin de lot : au plus ${sobriete.domMax} éléments, ${sobriete.requetesMax} requêtes et ${sobriete.poidsMo} Mo ajoutés au fichier de l’application (indicateurs de la méthode EcoIndex)`,
      'contrôlé en fin de lot (`FICHE-RSE.md`)',
    ],
    [
      'Frontend',
      services.length
        ? `Requêtes limitées par la CSP ${variante === 'V3' ? 'à Supabase et ' : ''}aux services externes déclarés au registre (${services.map((s) => s.nom).join(' ; ')}), aucun traceur, aucune police téléchargée`
        : variante === 'V3'
          ? 'Requêtes limitées à Supabase (CSP), aucun traceur, aucune police téléchargée'
          : 'Aucune requête vers un service tiers (CSP), aucun traceur, aucune police téléchargée',
      'satisfait',
    ],
    ['Frontend', 'Affichage des grandes listes mesuré (`npm run perf`, seuils dans package.json « controles »)', 'selon D4'],
    [
      'Backend',
      variante === 'V1' ? 'Sans objet (pas de serveur)' : 'Requêtes limitées aux fichiers modifiés ; sauvegardes en rotation',
      variante === 'V1' ? 'sans objet' : 'satisfait',
    ],
    [
      'Hébergement',
      variante === 'V3' ? 'Région et hébergeur à choisir avec un engagement environnemental' : 'Infrastructure existante de l’entreprise',
      'à évaluer',
    ],
    ['Durée de vie', 'Données conservées selon une durée définie (journal, comptes) ; purge outillée', 'satisfait (D6)'],
  ];
  return `# Auto-évaluation d’écoconception (RGESN 2024) : partielle

> Généré par \`npm run conformite\`. Référentiel général d’écoconception des services numériques (Arcep, Arcom, ADEME, mai 2024) : 78 critères en 8 familles. Ce tableau ne couvre que ${lignes.length} points, ceux que le kit garantit par construction : ce n’est pas une auto-évaluation complète ; les autres critères s’évaluent avec l’équipe projet (outil d’auto-évaluation de l’Arcep).

| Famille | Critère | État |
|---|---|---|
${lignes.map(([f, v, k]) => `| ${f} | ${cellule(v)} | ${k} |`).join('\n')}
`;
}

export const SOBRIETE_DEFAUT = { mode: 'standard', domMax: 1000, requetesMax: 10, poidsMo: 1 };
export const FICHIER_SOBRIETE_CODE = 'src/core/themes/sobriete.ts';
export const RAPPORT_SOBRIETE = 'reports/sobriete.json';
export const FICHE_RSE = join(DOSSIER, 'FICHE-RSE.md');

/** Valeur de MODE_SOBRE_PAR_DEFAUT dans src/core/themes/sobriete.ts (null si introuvable). */
export function modeSobreDuCode(racine = '.') {
  const chemin = join(racine, FICHIER_SOBRIETE_CODE);
  if (!existsSync(chemin)) return null;
  const m = /MODE_SOBRE_PAR_DEFAUT\s*(?::\s*boolean\s*)?=\s*(true|false)\b/.exec(readFileSync(chemin, 'utf8'));
  return m ? m[1] === 'true' : null;
}

/** Erreurs du champ « sobriete » de package.json et de son accord avec le code (choix D7). */
export function erreursSobriete(sobriete, modeSobreCode) {
  const e = [];
  if (!sobriete || typeof sobriete !== 'object')
    return [
      'package.json « sobriete » absent : ajouter { "mode": "standard", "domMax": 1000, "requetesMax": 10, "poidsMo": 1 } (champ protégé : demande dans plan/GARDE-FOUS.md, validée par un humain)',
    ];
  if (!['standard', 'sobre'].includes(sobriete.mode)) e.push('sobriete.mode : « standard » ou « sobre »');
  for (const champ of ['domMax', 'requetesMax', 'poidsMo'])
    if (typeof sobriete[champ] !== 'number' || !(sobriete[champ] > 0)) e.push(`sobriete.${champ} : nombre positif`);
  if (modeSobreCode === null) e.push(`${FICHIER_SOBRIETE_CODE} : MODE_SOBRE_PAR_DEFAUT introuvable`);
  else if (['standard', 'sobre'].includes(sobriete.mode) && modeSobreCode !== (sobriete.mode === 'sobre'))
    e.push(
      `choix D7 incohérent : package.json « sobriete.mode » = ${sobriete.mode} mais MODE_SOBRE_PAR_DEFAUT = ${modeSobreCode} (${FICHIER_SOBRIETE_CODE})`,
    );
  return e;
}

/** Les défauts d'apparence de registre.ts doivent suivre MODE_SOBRE_PAR_DEFAUT (sinon le choix D7 serait sans effet). */
export function erreursDefautsSobres(racine = '.') {
  const chemin = join(racine, 'src', 'core', 'themes', 'registre.ts');
  if (!existsSync(chemin)) return [];
  const texte = readFileSync(chemin, 'utf8');
  const e = [];
  if (!/decor:\s*z\.boolean\(\)\.default\(!MODE_SOBRE_PAR_DEFAUT\)/.test(texte))
    e.push('src/core/themes/registre.ts : « decor » doit valoir par défaut !MODE_SOBRE_PAR_DEFAUT (choix D7)');
  if (!/transparenceReduite:\s*z\.boolean\(\)\.default\(MODE_SOBRE_PAR_DEFAUT\)/.test(texte))
    e.push('src/core/themes/registre.ts : « transparenceReduite » doit valoir par défaut MODE_SOBRE_PAR_DEFAUT (choix D7)');
  return e;
}

/**
 * Répartition des tâches fonctionnelles (plan/tasks) entre Constructeur et Expert, et modèles de construction :
 * config/modeles.json (question M du cadrage) ; à défaut, ancienne décision D02 (« optimisé » ou « full Opus »).
 * modele : « unique » (le Constructeur, de niveau élevé, réalise aussi les tâches Expert), « optimisé » ou « non renseigné ».
 */
export function repartitionTaches(racine = '.') {
  const dossier = join(racine, 'plan', 'tasks');
  const compte = { constructeur: 0, expert: 0, nonRenseigne: 0 };
  if (existsSync(dossier))
    for (const nom of readdirSync(dossier).filter((n) => n.endsWith('.md'))) {
      const texte = readFileSync(join(dossier, nom), 'utf8').normalize('NFC');
      const m = /\*{0,2}Ex[ée]cutant\*{0,2}\s*:\s*\*{0,2}\s*([\p{L}-]+)/iu.exec(texte);
      const valeur = m?.[1].toLowerCase();
      if (valeur === 'expert') compte.expert += 1;
      else if (valeur === 'constructeur') compte.constructeur += 1;
      else compte.nonRenseigne += 1;
    }
  const catalogue = join(racine, 'config', 'modeles.json');
  if (existsSync(catalogue)) {
    try {
      const c = JSON.parse(readFileSync(catalogue, 'utf8'));
      const constructeur = c.modeles?.[c.selection?.constructeur];
      const expert = c.modeles?.[c.selection?.expert];
      if (constructeur && expert)
        return {
          ...compte,
          modele: constructeur.niveau === 'eleve' ? 'unique' : 'optimisé',
          nomConstructeur: constructeur.nom,
          nomExpert: expert.nom,
        };
    } catch {
      // Catalogue illisible : on se rabat sur DECISIONS.md.
    }
  }
  const decisions = join(racine, 'docs', 'DECISIONS.md');
  const ligne = existsSync(decisions)
    ? (readFileSync(decisions, 'utf8')
        .split('\n')
        .find((l) => /^\|\s*D02\s*\|/.test(l)) ?? '')
    : '';
  const fullOpus = /full\s+opus/i.test(ligne);
  const optimise = /optimis[ée]/i.test(ligne);
  const modele = fullOpus && !optimise ? 'unique' : optimise && !fullOpus ? 'optimisé' : 'non renseigné';
  return { ...compte, modele, nomConstructeur: fullOpus && !optimise ? 'Opus' : 'Sonnet', nomExpert: 'Opus' };
}

/** Mesures de reports/sobriete.json (null si absentes ou illisibles). */
export function lireMesures(racine = '.') {
  const chemin = join(racine, RAPPORT_SOBRIETE);
  if (!existsSync(chemin)) return null;
  try {
    const r = JSON.parse(readFileSync(chemin, 'utf8'));
    return Array.isArray(r.ecrans) ? r : null;
  } catch {
    return null;
  }
}

/** Fiche RSE : synthèse lisible des engagements et des mesures. */
export function ficheRse(c, { variante, application, budgetMo, sobriete = SOBRIETE_DEFAUT, taches, mesures }) {
  const h = exposition(c, variante);
  const restants = champsAConfirmer(c);
  const ecrans = mesures?.ecrans ?? [];
  const depassements = mesures?.depassements ?? [];
  const max = (cle) => (ecrans.length ? Math.max(...ecrans.map((m) => m[cle])) : 0);
  const etatSobriete = !mesures
    ? 'à mesurer (`npm run e2e:lot`)'
    : depassements.length
      ? `${depassements.length} dépassement(s) de budget`
      : `${ecrans.length} écran(s) dans les budgets`;
  const total = taches.constructeur + taches.expert + taches.nonRenseigne;
  const sansExecutant = taches.nonRenseigne ? `, ${taches.nonRenseigne} sans exécutant renseigné` : '';
  const repartition =
    taches.modele === 'unique'
      ? `${total} tâche(s) fonctionnelle(s), toutes construites par l’agent Constructeur (${taches.nomConstructeur}), qui réalise aussi les tâches Expert`
      : taches.modele === 'optimisé'
        ? `Tâches fonctionnelles : ${taches.constructeur} agent Constructeur (${taches.nomConstructeur}), ${taches.expert} agent Expert (${taches.nomExpert})${sansExecutant}`
        : `Tâches fonctionnelles : ${taches.constructeur} agent Constructeur, ${taches.expert} agent Expert${sansExecutant} ; modèles à confirmer (npm run modeles)`;
  const tableEcrans = ecrans.length
    ? [
        '| Écran | Éléments du DOM | Requêtes | Poids total chargé | Dont ajouté par l’écran |',
        '|---|---|---|---|---|',
        ...ecrans.map(
          (m) => `| \`${cellule(m.route)}\` | ${m.dom} | ${m.requetes} | ${(m.poidsKo / 1024).toFixed(2)} Mo | ${m.ajoutKo ?? 0} Ko |`,
        ),
      ].join('\n')
    : '_Pas encore de mesure : lancer `npm run e2e:lot` (compris dans `npm run check:lot`)._';
  return `# Fiche RSE — ${application}

> Générée par \`npm run conformite\` et à chaque \`npm run check:lot\`, à partir de \`src/conformite.json\`, \`package.json\` (« sobriete »), \`plan/tasks/\`, \`docs/DECISIONS.md\` et \`${RAPPORT_SOBRIETE}\` : ne pas modifier à la main.${mesures?.date ? ` Dernière mesure : ${mesures.date.slice(0, 10)}.` : ''}

## Synthèse

| Pilier | État | Détail |
|---|---|---|
| Données personnelles (RGPD) | ${restants.length ? `${restants.length} point(s) à confirmer` : 'renseigné'} | Personnes : ${c.donneesPersonnelles.personnes} ; base légale : ${cellule(c.donneesPersonnelles.baseLegale)} ; journal conservé ${c.conservation.journalMois} mois ; fiche du registre : \`REGISTRE-RGPD.md\` |
| Accessibilité (RGAA) | contrôlée à chaque fin de lot | Tests WCAG 2.2 A et AA (axe-core) et navigation au clavier sur tous les écrans (deux thèmes ; accueil dans tous les thèmes en finition ou quand un thème change) ; audit humain à faire (\`GRILLE-RGAA.md\`, \`DECLARATION-ACCESSIBILITE.md\`) |
| Écoconception (RGESN) | auto-évaluée | \`RGESN.md\` ; mode ${sobriete.mode === 'sobre' ? 'sobre par défaut' : 'standard, mode sobre disponible'} (D7) |
| Sobriété mesurée | ${etatSobriete} | Budgets par écran : ${sobriete.domMax} éléments, ${sobriete.requetesMax} requêtes, ${sobriete.poidsMo} Mo ajoutés au fichier de l’application (lui-même limité à ${budgetMo} Mo)${ecrans.length ? ` ; maximum mesuré : ${max('dom')} éléments, ${max('requetes')} requête(s), ${max('ajoutKo')} Ko ajoutés` : ''} |
| Hébergement | ${variante} | ${cellule(h.lieu)} Transferts : ${cellule(h.transfert)} |
| Construction par l’IA | modèle ${taches.modele} (question M) | ${repartition} |

## Sobriété par écran

Indicateurs de la méthode EcoIndex (taille du DOM, nombre de requêtes, poids chargé), mesurés à l’ouverture de chaque écran déclaré, cache vide, en mode démonstration${sobriete.mode === 'sobre' ? ', en mode sobre' : ''}.

${tableEcrans}
${depassements.length ? `\n**Dépassements** :\n\n${depassements.map((d) => `- ${cellule(d)}`).join('\n')}\n` : ''}
## Limites

- La note EcoIndex (A à G) n’est pas calculée par le kit : sa méthode est publiée sous licence non commerciale. Pour l’obtenir : extension de navigateur GreenIT-Analysis (toutes variantes, y compris sur le réseau interne), ou ecoindex.fr pour une application accessible depuis Internet (V3).
- Le poids total comprend le fichier unique de l’application (code, styles, polices), chargé une fois à l’ouverture et limité par \`npm run budget\` ; le budget par écran porte sur ce que l’écran charge en plus.
- Mesures en mode démonstration (données fictives) : ${variante === 'V1' ? 'les accès au dossier partagé' : variante === 'V2' ? 'les appels au serveur interne' : 'les appels à Supabase'} ne sont pas comptés. Les écrans dont l’adresse contient un paramètre (fiches détail) ne sont pas mesurés.
- L’empreinte de la construction elle-même (calcul des modèles d’IA) n’est pas mesurée : la répartition des tâches fonctionnelles ci-dessus en donne l’ordre de grandeur (Opus consomme davantage que Sonnet ; les tâches du socle ne sont pas comptées).
- RGPD et accessibilité : documents préparatoires, à valider par le DPO et par un audit humain avant la mise en service.
`;
}

/** Documents attendus pour la configuration donnée (chemin → contenu). */
export function documents(c, { variante, application, budgetMo, sobriete = SOBRIETE_DEFAUT, rgaa = null }) {
  return {
    [join(DOSSIER, 'REGISTRE-RGPD.md')]: registre(c, variante, application),
    [join(DOSSIER, 'DECLARATION-ACCESSIBILITE.md')]: declaration(c, application, rgaa),
    [join(DOSSIER, 'GRILLE-RGAA.md')]: grille(rgaa),
    [join(DOSSIER, 'RGESN.md')]: rgesn(variante, budgetMo, sobriete, servicesDe(c)),
  };
}

/** Nom de l'application : `NOM_APPLICATION` de src/core/app/marque.ts, sinon `name` de package.json. */
export function nomApplication(racine = '.') {
  const marque = join(racine, 'src', 'core', 'app', 'marque.ts');
  const m = existsSync(marque) ? /NOM_APPLICATION\s*=\s*(['"`])(.+?)\1/.exec(readFileSync(marque, 'utf8')) : null;
  if (m) return m[2];
  return JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8')).name ?? 'Application';
}

/** Nom encore générique (non renseigné au cadrage). */
export const nomGenerique = (nom) => /^(application|application-socle)$/i.test(nom.trim()) || /à renommer/i.test(nom);

function contexteProjet() {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  return {
    variante: detecterVariante('.', pkg.variante),
    application: nomApplication(),
    budgetMo: pkg.budget?.fichierMo ?? 3.5,
    sobriete: { ...SOBRIETE_DEFAUT, ...(pkg.sobriete ?? {}) },
    sobrieteBrute: pkg.sobriete,
    rgaa: contexteRgaa(),
  };
}

/** Référentiel, audit (fusionné avec le référentiel) et bilan ; null sans référentiel. */
function contexteRgaa(racine = '.') {
  const ref = lireReferentielRgaa(racine);
  if (!ref) return null;
  const chemin = join(racine, FICHIER_AUDIT_RGAA);
  let lu = null;
  if (existsSync(chemin)) {
    try {
      lu = JSON.parse(readFileSync(chemin, 'utf8'));
    } catch {
      lu = { illisible: true };
    }
  }
  const audit = fusionnerAuditRgaa(lu?.illisible ? null : lu, ref);
  return { ref, audit, lu, bilan: bilanRgaa(audit, ref) };
}

const texteAudit = (audit) => `${JSON.stringify(audit, null, 2)}\n`;

/** Écrit la fiche RSE avec les dernières mesures, sauf si seule la date de mesure a changé (dépôt laissé propre). */
function ecrireFicheRse(config, contexte) {
  mkdirSync(DOSSIER, { recursive: true });
  const nouvelle = ficheRse(config, { ...contexte, taches: repartitionTaches(), mesures: lireMesures() });
  const sansDate = (t) => t.replace(/\r\n/g, '\n').replace(/ Dernière mesure : \d{4}-\d{2}-\d{2}\./, '');
  if (existsSync(FICHE_RSE) && sansDate(readFileSync(FICHE_RSE, 'utf8')) === sansDate(nouvelle)) return;
  writeFileSync(FICHE_RSE, nouvelle);
}

/** Écrit les documents (appelé aussi par appliquer-variante) ; renvoie leur nombre, 0 sans configuration valide. */
export function genererDocuments() {
  if (!existsSync(FICHIER_CONFIG)) return 0;
  const config = JSON.parse(readFileSync(FICHIER_CONFIG, 'utf8'));
  if (erreursConfig(config).length) return 0;
  const contexte = contexteProjet();
  const attendus = documents(config, contexte);
  mkdirSync(DOSSIER, { recursive: true });
  for (const [chemin, contenu] of Object.entries(attendus)) writeFileSync(chemin, contenu);
  // Audit RGAA : créé ou complété, jamais écrasé (un fichier illisible est laissé tel quel pour ne rien perdre).
  if (contexte.rgaa && !contexte.rgaa.lu?.illisible) {
    const texte = texteAudit(contexte.rgaa.audit);
    if (!existsSync(FICHIER_AUDIT_RGAA) || readFileSync(FICHIER_AUDIT_RGAA, 'utf8').replace(/\r\n/g, '\n') !== texte)
      writeFileSync(FICHIER_AUDIT_RGAA, texte);
  }
  ecrireFicheRse(config, contexte);
  return Object.keys(attendus).length + 2;
}

function principal(args) {
  const verifier = args.includes('--verifier') || args.includes('--strict');
  const strict = args.includes('--strict');
  if (!existsSync(FICHIER_CONFIG)) {
    console.log(`[conformite] ${FICHIER_CONFIG} absent : variante pas encore appliquée, rien à vérifier.`);
    return 0;
  }
  let config;
  try {
    config = JSON.parse(readFileSync(FICHIER_CONFIG, 'utf8'));
  } catch (e) {
    console.error(`[conformite] ${FICHIER_CONFIG} illisible : ${e.message}`);
    return 1;
  }
  const erreurs = erreursConfig(config);
  if (erreurs.length) {
    console.error(`[conformite] ${FICHIER_CONFIG} invalide :\n${erreurs.map((e) => `  - ${e}`).join('\n')}`);
    return 1;
  }
  const contexte = contexteProjet();
  if (args.includes('--fiche-rse-seule')) {
    ecrireFicheRse(config, contexte);
    return 0;
  }
  const sobriete = [...erreursSobriete(contexte.sobrieteBrute, modeSobreDuCode()), ...erreursDefautsSobres()];
  if (sobriete.length) {
    console.error(`[conformite] Sobriété (choix D7) :\n${sobriete.map((e) => `  - ${e}`).join('\n')}`);
    return 1;
  }
  if (contexte.rgaa) {
    if (contexte.rgaa.lu?.illisible) {
      console.error(`[conformite] ${FICHIER_AUDIT_RGAA} illisible (JSON invalide) : à corriger à la main, rien n'a été écrasé.`);
      return 1;
    }
    const erreursRgaa = erreursAuditRgaa(contexte.rgaa.lu ?? contexte.rgaa.audit, contexte.rgaa.ref);
    if (erreursRgaa.length) {
      console.error(`[conformite] ${FICHIER_AUDIT_RGAA} :\n${erreursRgaa.map((e) => `  - ${e}`).join('\n')}`);
      return 1;
    }
  }
  const attendus = documents(config, contexte);
  if (!verifier) {
    console.log(`[conformite] ${genererDocuments()} documents à jour dans ${DOSSIER}/.`);
  } else {
    const perimes = Object.entries(attendus)
      .filter(([chemin, contenu]) => !existsSync(chemin) || readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n') !== contenu)
      .map(([chemin]) => chemin);
    if (
      contexte.rgaa &&
      (!contexte.rgaa.lu || readFileSync(FICHIER_AUDIT_RGAA, 'utf8').replace(/\r\n/g, '\n') !== texteAudit(contexte.rgaa.audit))
    )
      perimes.push(FICHIER_AUDIT_RGAA);
    if (perimes.length) {
      console.error(`[conformite] Documents absents ou pas à jour : ${perimes.join(', ')}. Lancez « npm run conformite ».`);
      return 1;
    }
    if (args.includes('--fiche-rse')) ecrireFicheRse(config, contexte);
  }
  const restants = champsAConfirmer(config);
  if (nomGenerique(contexte.application)) restants.push('nom de l’application (NOM_APPLICATION dans src/core/app/marque.ts)');
  if (config.donneesPersonnelles.personnes === 'aucune')
    console.warn('[conformite] « personnes : aucune » : le socle a des comptes nominatifs, qui sont des données personnelles. À vérifier.');
  if (restants.length) {
    const message = `[conformite] Encore à confirmer : ${restants.join(', ')}.`;
    if (strict) {
      console.error(`${message} À compléter avant la mise en service (finition).`);
      return 1;
    }
    console.warn(`${message} (bloquant en finition)`);
  }
  if (contexte.rgaa?.bilan.aTester)
    console.warn(
      `[conformite] Audit RGAA : ${contexte.rgaa.bilan.aTester} critère(s) sur ${contexte.rgaa.bilan.total} encore « à tester » (${FICHIER_AUDIT_RGAA}), à terminer avant la mise en service.`,
    );
  if (config.donneesPersonnelles.donneesSensibles)
    console.warn('[conformite] Données sensibles déclarées : analyse d’impact (AIPD) obligatoire avec le DPO.');
  if (verifier) console.log('[conformite] OK.');
  return 0;
}

if (estPrincipal(import.meta.url)) process.exit(principal(process.argv.slice(2)));
