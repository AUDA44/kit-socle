// Bloc « validations » du rapport qualité (v21.1), au format lu par Vigie (« vigie-validations », version 1).
// Vigie le reprend en « Déclaré », jamais en « Prouvé » : ce bloc ne contient donc aucun champ d'état, de statut ni de
// fiabilité, et une saisie incomplète n'est jamais exportée (nom, date et justification obligatoires ; preuve pour « oui »).
//
// Sources :
//   criteres     docs/conformite/VALIDATIONS.json (export de l'onglet Qualité › Validation et score), table CORRESPONDANCE ;
//   rgaa         docs/conformite/RGAA-AUDIT.json, critères portant leur propre auteur, date et justification ;
//   relecture    plan/relectures/ : dernière relecture acceptée et indépendante, empreinte = version relue ;
//   auditExterne dernier audit externe de VALIDATIONS.json (daté du passé, de moins de 3 ans).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FICHIER_VALIDATIONS = 'docs/conformite/VALIDATIONS.json';
const FICHIER_AUDIT_RGAA = 'docs/conformite/RGAA-AUDIT.json';
const DOSSIER_RELECTURES = 'plan/relectures';

/** Identifiant Vigie → critère(s) du kit. Une liste = critère agrégé (tous répondus, sinon rien). */
export const CORRESPONDANCE = {
  'rgpd-registre': 'rgpd-1',
  'rgpd-information': 'rgpd-4',
  'rgpd-conservation': 'rgpd-2',
  'rgpd-purge': 'rgpd-3',
  'rgpd-droits': 'rgpd-5',
  'rgpd-aipd': 'rgpd-10',
  'rgesn-utilite': 'rgesn-1.1',
  'rgesn-referent': 'rgesn-1.3',
  'rgesn-objectifs': 'rgesn-1.5',
  'rgesn-hebergeur': 'rgesn-8.1',
  'rgesn-sauvegardes': 'exploitation-1',
  'rgesn-contenus': ['rgesn-5.1', 'rgesn-5.2', 'rgesn-5.3', 'rgesn-5.4', 'rgesn-5.5', 'rgesn-5.6', 'rgesn-5.7'],
  'rgesn-contenus-revue': 'rgesn-5.8',
  'rgesn-ia-besoin': 'rgesn-9.1',
  'rgesn-ia-modele': 'rgesn-9.2',
  'a11y-lecteur': 'a11y-lecteur',
};

/** Identifiants reconnus par Vigie 4.2.0 (les autres sont ignorés par Vigie : le kit n'en écrit pas d'autres). */
export const IDENTIFIANTS_VIGIE = [...Object.keys(CORRESPONDANCE), 'relecture'];

const REPONSES = ['oui', 'non', 'na'];
const STATUT_RGAA = { conforme: 'oui', 'non-conforme': 'non', 'non-applicable': 'na' };
const estDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const texte = (t) => (typeof t === 'string' ? t.trim() : '');

const lire = (chemin) => {
  try {
    return JSON.parse(readFileSync(chemin, 'utf8'));
  } catch {
    return null;
  }
};

/**
 * Entrée exportable : réponse connue, auteur, date passée et justification ; preuve pour « oui ». `null` sinon.
 * Les champs sont ceux de Vigie, dans cet ordre, et rien d'autre (sauf `empreinte`, réservée à la relecture).
 */
export function entree({ reponse, auteur, date, justification, preuve = '' }, aujourdhui) {
  const e = { reponse, auteur: texte(auteur), date, justification: texte(justification), preuve: texte(preuve) };
  if (!REPONSES.includes(e.reponse) || !e.auteur || !estDate(e.date) || e.date > aujourdhui || !e.justification) return null;
  if (e.reponse === 'oui' && !e.preuve) return null;
  return e;
}

/** Dernière réponse enregistrée par critère (validations sans écran), datée du passé. */
function dernieres(enregistrements, aujourdhui) {
  const m = new Map();
  for (const r of enregistrements)
    if (r?.type === 'validation' && r.ecran == null && estDate(r.le) && r.le <= aujourdhui) m.set(r.critere, r);
  return m;
}

const versEntree = (r, aujourdhui) =>
  r ? entree({ reponse: r.reponse, auteur: r.par, date: r.le, justification: r.justification, preuve: r.preuve }, aujourdhui) : null;

/** Critère agrégé : tous les critères du kit répondus et complets ; « non » si l'un est « non », « na » si tous le sont. */
export function agreger(entrees, numeros) {
  if (entrees.some((e) => e === null)) return null;
  const reponse = entrees.some((e) => e.reponse === 'non') ? 'non' : entrees.every((e) => e.reponse === 'na') ? 'na' : 'oui';
  const recente = entrees.reduce((a, b) => (b.date > a.date ? b : a));
  const detail = (cle) =>
    entrees
      .map((e, i) => (e[cle] ? `${numeros[i]} : ${e[cle]}` : ''))
      .filter(Boolean)
      .join(' ; ');
  return { reponse, auteur: recente.auteur, date: recente.date, justification: detail('justification'), preuve: detail('preuve') };
}

/** Bloc `criteres` à partir des enregistrements de VALIDATIONS.json. */
export function criteresVigie(enregistrements, aujourdhui) {
  const reponses = dernieres(enregistrements, aujourdhui);
  const criteres = {};
  for (const [vigie, kit] of Object.entries(CORRESPONDANCE)) {
    const e = Array.isArray(kit)
      ? agreger(
          kit.map((k) => versEntree(reponses.get(k), aujourdhui)),
          kit.map((k) => k.replace(/^rgesn-/, '')),
        )
      : versEntree(reponses.get(kit), aujourdhui);
    if (e) criteres[vigie] = e;
  }
  return criteres;
}

/** Nom de la page ou de l'écran audité : le périmètre de l'audit s'il est renseigné. */
function nomPerimetre(audit) {
  const p = texte(audit?.perimetre);
  return p && !/à confirmer/i.test(p) ? p : 'Application entière';
}

/** Bloc `rgaa` à partir de RGAA-AUDIT.json : seuls les critères avec leur propre auteur, date et justification. */
export function rgaaVigie(audit, aujourdhui) {
  const criteres = {};
  for (const [numero, c] of Object.entries(audit?.criteres ?? {})) {
    const reponse = STATUT_RGAA[c?.statut];
    if (!reponse) continue;
    const e = entree({ reponse, auteur: c.auteur, date: c.date, justification: c.commentaire, preuve: c.preuve }, aujourdhui);
    if (e) criteres[numero] = e;
  }
  return Object.keys(criteres).length ? { [nomPerimetre(audit)]: criteres } : {};
}

const EN_TETE_RELECTURE = /^#\s*Relecture du lot\s+(\S+)\s+—\s+(\d{4}-\d{2}-\d{2})\s+—\s+(.+?)\s+—\s+indépendante\s*:\s*oui\s*$/im;

/** Relecture acceptée et indépendante la plus récente, avec l'empreinte de la version relue ; `null` sinon. */
export function relectureVigie(fichiers, aujourdhui) {
  let retenue = null;
  for (const { nom, contenu } of fichiers) {
    const t = contenu;
    const tete = EN_TETE_RELECTURE.exec(t);
    const diff = /Diff\s*:\s*([^\s<>]+)\.\.([^\s<>]+)/i.exec(t);
    if (!tete || !diff || !/^[\s*_]*Verdict\s*:\s*lot accepté\s*\.?[\s*_]*$/im.test(t)) continue;
    const e = entree(
      {
        reponse: 'oui',
        auteur: tete[3],
        date: tete[2],
        justification: `Relecture indépendante du lot ${tete[1]} : lot accepté`,
        preuve: `${DOSSIER_RELECTURES}/${nom}`,
      },
      aujourdhui,
    );
    if (e && (!retenue || e.date >= retenue.date)) retenue = { ...e, empreinte: diff[2] };
  }
  return retenue;
}

/** Audit externe valable (daté du passé, de moins de 3 ans) au format de Vigie, sinon `null`. */
export function auditVigie(enregistrements, aujourdhui) {
  const audits = enregistrements.filter((r) => r?.type === 'audit-externe');
  const a = audits.at(-1);
  if (!a || !estDate(a.date) || a.date > aujourdhui) return null;
  const [y, m, d] = a.date.split('-').map(Number);
  const limite = `${y + 3}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (limite <= aujourdhui || !texte(a.organisme) || !texte(a.lien) || typeof a.taux !== 'number' || a.taux < 0 || a.taux > 100)
    return null;
  return { organisme: texte(a.organisme), date: a.date, taux: a.taux, lien: texte(a.lien) };
}

/** Bloc complet, lu dans le projet. */
export function blocValidations(racine, projet, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const fichier = lire(join(racine, FICHIER_VALIDATIONS));
  const enregistrements = fichier?.format === 1 && Array.isArray(fichier.enregistrements) ? fichier.enregistrements : [];
  const dossier = join(racine, DOSSIER_RELECTURES);
  const relectures = existsSync(dossier)
    ? readdirSync(dossier)
        .filter((f) => f.endsWith('.md') && f !== 'README.md')
        .sort()
        .map((nom) => ({ nom, contenu: readFileSync(join(dossier, nom), 'utf8') }))
    : [];
  const criteres = criteresVigie(enregistrements, aujourdhui);
  const relecture = relectureVigie(relectures, aujourdhui);
  if (relecture) criteres.relecture = relecture;
  return {
    format: 'vigie-validations',
    version: 1,
    projet,
    criteres,
    rgaa: rgaaVigie(lire(join(racine, FICHIER_AUDIT_RGAA)), aujourdhui),
    auditExterne: auditVigie(enregistrements, aujourdhui),
  };
}
