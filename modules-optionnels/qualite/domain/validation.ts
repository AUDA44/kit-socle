/**
 * Validation manuelle et score honnête (v21) : fonctions pures, sans navigateur ni stockage.
 *
 * Règles :
 * - un critère couvert par des contrôles automatiques ne se déclare pas : il est « prouvé » si tous ces contrôles sont
 *   sans écart et vérifiés sur la version mesurée, « à traiter » sinon ;
 * - une réponse « Oui » sans preuve, ou « Non applicable » sans justification, compte comme non évaluée ;
 * - une réponse expire après la durée de validité de son critère ;
 * - un « déclaré » ne devient jamais « prouvé » ;
 * - score d'un domaine = moyenne de ses sources (contrôles automatiques, puis chaque famille de critères manuels) ;
 *   score global = moyenne des 8 domaines ; les parts prouvée et déclarée se calculent de la même façon.
 */
import { CRITERES, FAMILLES, type CritereManuel, type IdFamille } from './criteres';
import { DOMAINES, type Controle, type IdDomaine, type RapportQualite } from './rapport';

export type Reponse = 'oui' | 'non' | 'na';

/** Réponse saisie sur un critère (et un écran pour le RGAA). Les réponses s'ajoutent : la plus récente compte. */
export interface ValidationCritere {
  id: string;
  type: 'validation';
  critere: string;
  /** Écran de l'échantillon (critères RGAA), `null` sinon. */
  ecran: string | null;
  reponse: Reponse;
  justification: string;
  /** Lien ou référence de la preuve (capture, rapport, ticket). */
  preuve: string;
  par: string;
  /** Date ISO (AAAA-MM-JJ). */
  le: string;
}

/** Écrans audités pour le RGAA (échantillon). */
export interface EchantillonEcrans {
  id: string;
  type: 'echantillon';
  ecrans: { id: string; nom: string }[];
  par: string;
  le: string;
}

/** Audit externe saisi : seule façon d'afficher « conforme ». */
export interface AuditExterne {
  id: string;
  type: 'audit-externe';
  referentiel: string;
  organisme: string;
  date: string;
  /** Taux de conformité publié par l'auditeur, en %. */
  taux: number;
  lien: string;
  par: string;
  le: string;
}

export type EnregistrementQualite = ValidationCritere | EchantillonEcrans | AuditExterne;

export type Etat = 'prouve' | 'declare' | 'na' | 'non' | 'echec' | 'expire' | 'non-evalue';

export const LIBELLES_ETAT: Record<Etat, string> = {
  prouve: 'Prouvé',
  declare: 'Déclaré',
  na: 'Non applicable',
  non: 'Non',
  echec: 'Test en échec',
  expire: 'Expiré',
  'non-evalue': 'Non évalué',
};

/** Seuil d'alerte : au-delà, le score repose surtout sur des déclarations. */
export const SEUIL_DECLARE = 30;

/**
 * Droit d'enregistrer des validations : même règle que le serveur (V2, V3), car elles valent pour toute l'application :
 * compte actif, administrateur ou rôle global « qualite » (un rôle sur un seul projet ne suffit pas).
 */
export function peutValiderQualite(compte: { actif: boolean; roles: Readonly<Record<string, string>> } | null | undefined): boolean {
  if (!compte?.actif) return false;
  return compte.roles['*'] === 'admin' || compte.roles['*'] === 'qualite';
}

/** Ajoute `mois` mois à une date ISO (jour conservé, borné à la fin du mois). */
export function ajouterMois(dateIso: string, mois: number): string {
  const [a, m, j] = dateIso.slice(0, 10).split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + mois;
  const annee = Math.floor(total / 12);
  const moisCible = (total % 12) + 1;
  const dernierJour = new Date(Date.UTC(annee, moisCible, 0)).getUTCDate();
  return `${annee}-${String(moisCible).padStart(2, '0')}-${String(Math.min(j, dernierJour)).padStart(2, '0')}`;
}

export function estExpiree(v: ValidationCritere, critere: CritereManuel, aujourdhui: string): boolean {
  return ajouterMois(v.le, critere.validiteMois) <= aujourdhui.slice(0, 10);
}

/** Une réponse est recevable si elle n'est pas datée dans le futur, si « Oui » porte une preuve et « Non applicable » une justification. */
export function estRecevable(v: ValidationCritere, aujourdhui: string): boolean {
  if (v.le > aujourdhui.slice(0, 10)) return false;
  if (v.reponse === 'oui') return v.preuve.trim().length > 0;
  if (v.reponse === 'na') return v.justification.trim().length > 0;
  return true;
}

/** Problème d'une réponse avant enregistrement (`null` si elle est recevable). */
export function problemeReponse(r: Pick<ValidationCritere, 'reponse' | 'justification' | 'preuve'>, critere: CritereManuel): string | null {
  if (critere.couvertPar?.length) return 'Ce critère est vérifié par les tests : il ne se déclare pas.';
  if (r.reponse === 'oui' && !r.preuve.trim()) return 'Une preuve est obligatoire pour répondre « Oui ».';
  if (r.reponse === 'na' && !r.justification.trim()) return 'Une justification est obligatoire pour « Non applicable ».';
  return null;
}

/**
 * Dernière réponse par critère et écran (clé `critere|ecran`), dans l'ordre d'enregistrement (les ajouts se font en fin de
 * liste) : la date saisie ne départage jamais, et une réponse datée dans le futur est ignorée.
 */
export function dernieresReponses(enregistrements: readonly EnregistrementQualite[], aujourdhui: string): Map<string, ValidationCritere> {
  const m = new Map<string, ValidationCritere>();
  for (const e of enregistrements)
    if (e.type === 'validation' && e.le <= aujourdhui.slice(0, 10)) m.set(`${e.critere}|${e.ecran ?? ''}`, e);
  return m;
}

/** Échantillon le plus récemment enregistré (aucun écran si rien n'est saisi). */
export function echantillonCourant(enregistrements: readonly EnregistrementQualite[]): EchantillonEcrans['ecrans'] {
  let dernier: EchantillonEcrans | null = null;
  for (const e of enregistrements) if (e.type === 'echantillon') dernier = e;
  return dernier?.ecrans ?? [];
}

/** Durée de validité d'un audit externe, en mois. */
export const VALIDITE_AUDIT_MOIS = 36;

/** Dernier audit externe enregistré, s'il n'est ni daté dans le futur ni plus vieux que sa validité ; sinon `null`. */
export function dernierAuditExterne(enregistrements: readonly EnregistrementQualite[], aujourdhui: string): AuditExterne | null {
  let dernier: AuditExterne | null = null;
  for (const e of enregistrements) if (e.type === 'audit-externe') dernier = e;
  if (!dernier) return null;
  const jour = aujourdhui.slice(0, 10);
  return dernier.date <= jour && ajouterMois(dernier.date, VALIDITE_AUDIT_MOIS) > jour ? dernier : null;
}

/** Contrôles automatiques prouvés : rapport issu d'un contrôle de fin de lot et non périmé. */
export interface ContexteAuto {
  rapport: RapportQualite | null;
  /** Faux si le rapport est périmé ou manuel : ses résultats ne prouvent rien sur la version livrée. */
  prouvant: boolean;
}

function controle(rapport: RapportQualite | null, id: string): Controle | undefined {
  return rapport?.domaines.flatMap((d) => d.controles).find((c) => c.id === id);
}

function etatReponse(v: ValidationCritere | undefined, c: CritereManuel, aujourdhui: string): Etat {
  if (!v || !estRecevable(v, aujourdhui)) return 'non-evalue';
  if (estExpiree(v, c, aujourdhui)) return 'expire';
  return v.reponse === 'oui' ? 'declare' : v.reponse;
}

/** État d'un critère manuel. */
export function etatCritere(
  c: CritereManuel,
  reponses: Map<string, ValidationCritere>,
  ecrans: readonly { id: string }[],
  auto: ContexteAuto,
  aujourdhui: string,
): Etat {
  if (c.couvertPar?.length) {
    const ctrls = c.couvertPar.map((id) => controle(auto.rapport, id));
    if (ctrls.some((x) => x === undefined)) return 'non-evalue';
    if (ctrls.some((x) => x!.statut !== 'ok')) return 'echec';
    return auto.prouvant && ctrls.every((x) => x!.fiabilite === 'verifie') ? 'prouve' : 'non-evalue';
  }
  if (c.grain === 'application') return etatReponse(reponses.get(`${c.id}|`), c, aujourdhui);
  // Par écran : non dès qu'un écran est non ; conforme si tous répondus, au moins un oui ; NA si tous NA.
  if (ecrans.length === 0) return 'non-evalue';
  const etats = ecrans.map((e) => etatReponse(reponses.get(`${c.id}|${e.id}`), c, aujourdhui));
  if (etats.includes('non')) return 'non';
  if (etats.includes('non-evalue')) return 'non-evalue';
  if (etats.includes('expire')) return 'expire';
  return etats.includes('declare') ? 'declare' : 'na';
}

export interface Parts {
  /** Score sur 100 : prouvé + déclaré + non prouvé. */
  score: number;
  /** Contrôles automatiques vérifiés sur la version mesurée, critères couverts par eux. */
  prouve: number;
  /** Critères validés à la main (nom, date, preuve). */
  declare: number;
  /** Contrôles automatiques non vérifiables (détectés, renseignés au cadrage, ou rapport périmé). */
  nonProuve: number;
}

export interface BilanFamille extends Parts {
  famille: IdFamille;
  /** Critères à évaluer à la main (hors non applicables et hors critères prouvés par les tests). */
  applicables: number;
  etats: Record<Etat, number>;
}

export interface BilanDomaine extends Parts {
  domaine: IdDomaine;
  /** Sources moyennées : contrôles automatiques, critères manuels du domaine (0 : domaine non évalué, compté 0). */
  sources: number;
}

export interface BilanQualite extends Parts {
  domaines: BilanDomaine[];
  familles: BilanFamille[];
  /** Vrai si plus de 30 % du score repose sur des déclarations. */
  surtoutDeclaratif: boolean;
  /** Part des critères manuels répondus « Non applicable », en %. */
  partNonApplicable: number;
  /** Vrai si plus de 30 % des critères manuels sont « Non applicable ». */
  beaucoupNonApplicable: boolean;
  auditExterne: AuditExterne | null;
  rgaa: TauxRgaa;
}

const arrondi = (x: number): number => Math.round(x * 10) / 10;
const ZERO: Parts = { score: 0, prouve: 0, declare: 0, nonProuve: 0 };

function vide(): Record<Etat, number> {
  return { prouve: 0, declare: 0, na: 0, non: 0, echec: 0, expire: 0, 'non-evalue': 0 };
}

/**
 * Parts des critères manuels d'un domaine, toutes familles confondues (chaque critère pèse autant) :
 * déclarés / applicables. Les critères prouvés par les tests ne comptent pas : leurs contrôles sont déjà dans la source
 * automatique. `null` si aucun critère n'est applicable.
 */
function partsManuelles(etats: Record<Etat, number>): Parts | null {
  const applicables = etats.declare + etats.non + etats.echec + etats.expire + etats['non-evalue'];
  if (applicables === 0) return null;
  const declare = (100 * etats.declare) / applicables;
  return { score: declare, prouve: 0, declare, nonProuve: 0 };
}

/**
 * Parts des contrôles automatiques d'un domaine (sans écart = 1, à améliorer = ½). Vérifié sur un rapport prouvant :
 * « prouvé » ; détecté ou renseigné au cadrage, ou rapport périmé : « non prouvé » ; estimation (indicatif) : 0.
 * Le contrôle « audit-rgaa » est remplacé par la grille.
 */
function partsAuto(controles: readonly Controle[], prouvant: boolean): Parts | null {
  const liste = controles.filter((c) => c.id !== 'audit-rgaa');
  if (liste.length === 0) return null;
  let prouve = 0;
  let nonProuve = 0;
  for (const c of liste) {
    const v = c.statut === 'ok' ? 1 : c.statut === 'ameliorer' ? 0.5 : 0;
    if (c.fiabilite === 'indicatif') continue;
    if (prouvant && c.fiabilite === 'verifie') prouve += v;
    else nonProuve += v;
  }
  const n = liste.length;
  return { score: (100 * (prouve + nonProuve)) / n, prouve: (100 * prouve) / n, declare: 0, nonProuve: (100 * nonProuve) / n };
}

/** Moyenne de parts ; `n` = nombre de termes (les absents comptent 0). */
function moyenne(parts: readonly Parts[], n = parts.length): Parts {
  if (n === 0) return ZERO;
  const somme = (k: keyof Parts) => parts.reduce((a, p) => a + p[k], 0) / n;
  return { score: somme('score'), prouve: somme('prouve'), declare: somme('declare'), nonProuve: somme('nonProuve') };
}

export interface TauxRgaa {
  conformes: number;
  nonConformes: number;
  nonApplicables: number;
  /** Non évalués ou expirés. */
  aTester: number;
  /** Conformes / (conformes + non conformes), en % ; provisoire tant que `aTester` > 0. */
  taux: number | null;
}

/** Taux RGAA selon la méthode officielle : un critère est conforme s'il l'est sur tous les écrans de l'échantillon. */
export function tauxRgaa(etats: readonly Etat[]): TauxRgaa {
  const conformes = etats.filter((e) => e === 'declare' || e === 'prouve').length;
  const nonConformes = etats.filter((e) => e === 'non' || e === 'echec').length;
  const nonApplicables = etats.filter((e) => e === 'na').length;
  const aTester = etats.length - conformes - nonConformes - nonApplicables;
  const evalues = conformes + nonConformes;
  return { conformes, nonConformes, nonApplicables, aTester, taux: evalues ? arrondi((100 * conformes) / evalues) : null };
}

/** Seuil d'alerte sur la part de critères « Non applicable », en %. */
export const SEUIL_NON_APPLICABLE = 30;

/** Bilan complet : états, scores par famille, par domaine et global (moyenne des 8 domaines, un domaine non évalué compte 0). */
export function bilanQualite(
  enregistrements: readonly EnregistrementQualite[],
  auto: ContexteAuto,
  aujourdhui: string,
  criteres: readonly CritereManuel[] = CRITERES,
): BilanQualite {
  const reponses = dernieresReponses(enregistrements, aujourdhui);
  const ecrans = echantillonCourant(enregistrements);
  const etatsParFamille = new Map<IdFamille, Record<Etat, number>>();
  const manuelsParDomaine = new Map<IdDomaine, Record<Etat, number>>();
  const manuelsParFamille = new Map<IdFamille, Record<Etat, number>>();
  const etatsRgaa: Etat[] = [];
  let manuels = 0;
  let nonApplicables = 0;
  for (const c of criteres) {
    const e = etatCritere(c, reponses, ecrans, auto, aujourdhui);
    if (c.famille === 'rgaa') etatsRgaa.push(e);
    const f = etatsParFamille.get(c.famille) ?? vide();
    f[e] += 1;
    etatsParFamille.set(c.famille, f);
    // Un critère prouvé par les tests n'entre pas dans la part manuelle : ses contrôles comptent déjà.
    if (c.couvertPar?.length) continue;
    manuels += 1;
    if (e === 'na') nonApplicables += 1;
    const d = manuelsParDomaine.get(c.domaine) ?? vide();
    d[e] += 1;
    manuelsParDomaine.set(c.domaine, d);
    const fm = manuelsParFamille.get(c.famille) ?? vide();
    fm[e] += 1;
    manuelsParFamille.set(c.famille, fm);
  }
  const familles: BilanFamille[] = FAMILLES.filter((f) => etatsParFamille.has(f.id)).map((f) => {
    const etats = etatsParFamille.get(f.id)!;
    const m = manuelsParFamille.get(f.id) ?? vide();
    const p = partsManuelles(m) ?? ZERO;
    const applicables = m.declare + m.non + m.echec + m.expire + m['non-evalue'];
    return { famille: f.id, applicables, etats, ...arrondirParts(p) };
  });
  const domaines: BilanDomaine[] = DOMAINES.map((d) => {
    const sources: Parts[] = [];
    const a = partsAuto(auto.rapport?.domaines.find((x) => x.id === d.id)?.controles ?? [], auto.prouvant);
    if (a) sources.push(a);
    const m = manuelsParDomaine.get(d.id);
    const pm = m ? partsManuelles(m) : null;
    if (pm) sources.push(pm);
    return { domaine: d.id, sources: sources.length, ...arrondirParts(moyenne(sources)) };
  });
  const global = arrondirParts(moyenne(domaines, DOMAINES.length));
  const partNonApplicable = manuels ? arrondi((100 * nonApplicables) / manuels) : 0;
  return {
    ...global,
    domaines,
    familles,
    surtoutDeclaratif: global.score > 0 && global.declare / global.score > SEUIL_DECLARE / 100,
    partNonApplicable,
    beaucoupNonApplicable: partNonApplicable > SEUIL_NON_APPLICABLE,
    auditExterne: dernierAuditExterne(enregistrements, aujourdhui),
    rgaa: tauxRgaa(etatsRgaa),
  };
}

function arrondirParts(p: Parts): Parts {
  return { score: arrondi(p.score), prouve: arrondi(p.prouve), declare: arrondi(p.declare), nonProuve: arrondi(p.nonProuve) };
}

/**
 * Phrase du score, en entiers qui s'additionnent : « 93 %, dont 82 % prouvés et 11 % déclarés » (« … et 3 % non prouvés »
 * quand des contrôles automatiques ne sont pas vérifiables).
 */
export function phraseScore(p: Parts): string {
  const total = Math.round(p.score);
  const prouve = Math.min(Math.round(p.prouve), total);
  const nonProuve = Math.min(Math.round(p.nonProuve), total - prouve);
  const declare = Math.max(0, total - prouve - nonProuve);
  const f = (x: number) => `${String(x)} %`;
  return nonProuve
    ? `${f(total)}, dont ${f(prouve)} prouvés, ${f(declare)} déclarés et ${f(nonProuve)} non prouvés`
    : `${f(total)}, dont ${f(prouve)} prouvés et ${f(declare)} déclarés`;
}

/** Qualificatif de l'évaluation : « conforme » n'apparaît qu'avec un audit externe. */
export function qualificatif(audit: AuditExterne | null): string {
  return audit
    ? `Audit externe ${audit.referentiel} : ${audit.taux} % (${audit.organisme}, ${audit.date})`
    : 'Auto-évaluation (aucun audit externe valable)';
}
