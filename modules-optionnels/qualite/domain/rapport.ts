/**
 * Rapport qualité : types, scores et tris, en fonctions pures (aucun accès au navigateur ni au stockage).
 * Le rapport est produit hors de l'application (contrôle de fin de lot) puis intégré à la livraison.
 */

export type IdDomaine = 'securite' | 'rgpd' | 'accessibilite' | 'sobriete' | 'compatibilite' | 'dependances' | 'robustesse' | 'code';
export type Statut = 'ok' | 'ameliorer' | 'nonconforme';
/** Origine de la mesure : testée, détectée, renseignée au cadrage ou estimée. */
export type Fiabilite = 'verifie' | 'heuristique' | 'declaratif' | 'indicatif';
export type Effort = 'faible' | 'moyen' | 'fort';
export type Niveau = 'bon' | 'surveiller' | 'corriger';

export interface Controle {
  id: string;
  nom: string;
  statut: Statut;
  fiabilite: Fiabilite;
  detail: string;
  preconisation: string | null;
  ou: string | null;
  effort: Effort | null;
}

export interface Domaine {
  id: IdDomaine;
  /** Ce que le contrôle ne couvre pas (« Pas un test d'intrusion. »). */
  limite: string;
  controles: Controle[];
}

export interface RapportQualite {
  format: 1;
  date: string;
  commit: string;
  modifsNonCommitees: boolean;
  application: string;
  variante: string;
  domaines: Domaine[];
  precedent: { date: string; commit: string; scores: Partial<Record<IdDomaine, number>> } | null;
  sobriete: { poidsOuvertureOctets: number; ajoutMaxOctets: number; ecrans: number } | null;
  /** « check:lot » : produit à la fin d'un contrôle de fin de lot réussi ; « manuel » : lancé à part, rien n'y est prouvé. */
  origine?: 'check:lot' | 'manuel';
  /** Bilan de l'audit RGAA 4.1.2 (docs/conformite/RGAA-AUDIT.json) ; absent ou null avant la v15 du kit. */
  rgaa?: BilanRgaa | null;
}

/** Bilan de l'audit RGAA : saisi par l'auditeur, donc déclaratif. Taux = conformes / (conformes + non conformes). */
export interface BilanRgaa {
  referentiel: string;
  total: number;
  conformes: number;
  nonConformes: number;
  nonApplicables: number;
  aTester: number;
  taux: number | null;
  etat: 'en-cours' | 'totalement' | 'partiellement' | 'non-conforme';
  nonConformites: { numero: string; titre: string; commentaire: string }[];
}

export const LIBELLES_ETAT_RGAA: Record<BilanRgaa['etat'], string> = {
  'en-cours': 'Audit en cours',
  totalement: 'Totalement conforme',
  partiellement: 'Partiellement conforme',
  'non-conforme': 'Non conforme',
};

/** Taux à la française (« 87,5 % »), tiret s'il n'est pas calculable. */
export function formaterTaux(taux: number | null): string {
  return taux === null ? '—' : `${String(taux).replace('.', ',')} %`;
}

/** Rapport tel qu'intégré à l'application livrée : il sait de quelle version il a été livré. */
export interface RapportIntegre extends RapportQualite {
  versionLivree: string;
  livreAvecModifs: boolean;
}

/** Couleur d'un domaine : un jeton de thème (la correspondance avec les classes est faite côté écran). */
export type TonDomaine = 'info' | 'accent' | 'nat-demande' | 'success' | 'rec-campagne' | 'rec-reportee' | 'nat-anomalie' | 'neutral';

export interface DefinitionDomaine {
  id: IdDomaine;
  nom: string;
  /** Tracé SVG (grille 24 × 24, trait, style Lucide). */
  icone: string;
  ton: TonDomaine;
}

/** Les 8 domaines, dans l'ordre fixe du radar (premier en haut, sens horaire). */
export const DOMAINES: readonly DefinitionDomaine[] = [
  { id: 'securite', nom: 'Sécurité', icone: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z', ton: 'info' },
  {
    id: 'rgpd',
    nom: 'RGPD',
    icone: 'M15 20v-1.5A3.5 3.5 0 0 0 11.5 15h-5A3.5 3.5 0 0 0 3 18.5V20M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM16 11l2 2 4-4',
    ton: 'accent',
  },
  {
    id: 'accessibilite',
    nom: 'Accessibilité',
    icone: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 9l7 1.5L19 9M12 10.5V15l-3 6M12 15l3 6',
    ton: 'nat-demande',
  },
  { id: 'sobriete', nom: 'Sobriété', icone: 'M11 20A7 7 0 0 1 4 13c0-6 5-9 16-9 0 11-3 16-9 16zM4 20c4-4 7-6 11-8', ton: 'success' },
  {
    id: 'compatibilite',
    nom: 'Compatibilité',
    icone: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 21h8M12 17v4',
    ton: 'rec-campagne',
  },
  { id: 'dependances', nom: 'Dépendances', icone: 'M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8', ton: 'rec-reportee' },
  { id: 'robustesse', nom: 'Robustesse', icone: 'M22 12h-4l-3 9L9 3l-3 9H2', ton: 'nat-anomalie' },
  { id: 'code', nom: 'Qualité du code', icone: 'M16 18l6-6-6-6M8 6l-6 6 6 6', ton: 'neutral' },
];

export const IDS_DOMAINES: readonly IdDomaine[] = DOMAINES.map((d) => d.id);

export const LIBELLES_NIVEAU: Record<Niveau, string> = { bon: 'Bon', surveiller: 'À surveiller', corriger: 'À corriger' };
export const LIBELLES_STATUT: Record<Statut, string> = { ok: 'Sans écart', ameliorer: 'À améliorer', nonconforme: 'Non conforme' };
export const LIBELLES_FIABILITE: Record<Fiabilite, string> = {
  verifie: 'Vérifié',
  heuristique: 'Heuristique',
  declaratif: 'Déclaratif',
  indicatif: 'Indicatif',
};

export function definitionDomaine(id: IdDomaine): DefinitionDomaine {
  return DOMAINES.find((d) => d.id === id)!;
}

/** Score sur 100 : sans écart = 1, à améliorer = ½, non conforme = 0. Un domaine sans contrôle vaut 100. */
export function scoreDomaine(d: Domaine): number {
  const n = d.controles.length;
  if (n === 0) return 100;
  const ok = d.controles.filter((c) => c.statut === 'ok').length;
  const ameliorer = d.controles.filter((c) => c.statut === 'ameliorer').length;
  return Math.round((100 * (ok + ameliorer / 2)) / n);
}

export function niveau(score: number): Niveau {
  if (score >= 85) return 'bon';
  if (score >= 65) return 'surveiller';
  return 'corriger';
}

/** Répartition des contrôles d'un domaine. */
export function repartition(d: Domaine): { nonconforme: number; ameliorer: number; ok: number } {
  return {
    nonconforme: d.controles.filter((c) => c.statut === 'nonconforme').length,
    ameliorer: d.controles.filter((c) => c.statut === 'ameliorer').length,
    ok: d.controles.filter((c) => c.statut === 'ok').length,
  };
}

export interface Comptes {
  nonconforme: number;
  ameliorer: number;
  ok: number;
  /** Contrôles déclaratifs encore à confirmer par un humain (non « sans écart »). */
  aConfirmer: number;
  total: number;
}

export function compter(rapport: RapportQualite): Comptes {
  const tous = rapport.domaines.flatMap((d) => d.controles);
  return {
    nonconforme: tous.filter((c) => c.statut === 'nonconforme').length,
    ameliorer: tous.filter((c) => c.statut === 'ameliorer').length,
    ok: tous.filter((c) => c.statut === 'ok').length,
    aConfirmer: tous.filter((c) => c.fiabilite === 'declaratif' && c.statut !== 'ok').length,
    total: tous.length,
  };
}

const RANG_STATUT: Record<Statut, number> = { nonconforme: 0, ameliorer: 1, ok: 2 };
const RANG_EFFORT: Record<Effort, number> = { faible: 0, moyen: 1, fort: 2 };
const RANG_FIABILITE: Record<Fiabilite, number> = { verifie: 0, heuristique: 1, declaratif: 2, indicatif: 3 };

/** Ordre de traitement : non conforme d'abord, puis effort faible avant fort (inconnu en dernier), puis fiabilité. */
export function comparerPriorite(a: Controle, b: Controle): number {
  return (
    RANG_STATUT[a.statut] - RANG_STATUT[b.statut] ||
    (a.effort === null ? 3 : RANG_EFFORT[a.effort]) - (b.effort === null ? 3 : RANG_EFFORT[b.effort]) ||
    RANG_FIABILITE[a.fiabilite] - RANG_FIABILITE[b.fiabilite]
  );
}

export interface Priorite {
  controle: Controle;
  domaine: IdDomaine;
}

/** Tous les contrôles à traiter (non « sans écart »), triés ; à égalité, l'ordre des domaines puis du rapport est conservé. */
export function aTraiter(rapport: RapportQualite): Priorite[] {
  return rapport.domaines
    .flatMap((d) => d.controles.filter((c) => c.statut !== 'ok').map((controle) => ({ controle, domaine: d.id })))
    .sort((a, b) => comparerPriorite(a.controle, b.controle));
}

/** Les `n` premiers contrôles à traiter. */
export function priorites(rapport: RapportQualite, n = 4): Priorite[] {
  return aTraiter(rapport).slice(0, Math.max(0, n));
}

/** Point principal d'un domaine : son premier contrôle à traiter, `null` s'il n'y a aucun écart. */
export function pointPrincipal(d: Domaine): Controle | null {
  return [...d.controles].filter((c) => c.statut !== 'ok').sort(comparerPriorite)[0] ?? null;
}

/** Écart de score avec la mesure précédente ; `null` si elle n'existe pas ou ne couvre pas le domaine. */
export function tendance(rapport: RapportQualite, id: IdDomaine): number | null {
  const avant = rapport.precedent?.scores[id];
  const domaine = rapport.domaines.find((d) => d.id === id);
  if (avant === undefined || domaine === undefined) return null;
  return scoreDomaine(domaine) - avant;
}

/** Le rapport est périmé si l'application livrée n'est plus celle qui a été mesurée. */
export function estPerime(r: RapportIntegre): boolean {
  // Sans git, les versions valent « inconnu » : impossible de prouver que la mesure porte sur la version livrée.
  if (r.commit === 'inconnu' || r.versionLivree === 'inconnu' || r.origine === 'manuel') return true;
  return r.versionLivree !== r.commit || r.livreAvecModifs || r.modifsNonCommitees;
}

const STATUTS: readonly string[] = ['ok', 'ameliorer', 'nonconforme'];
const FIABILITES: readonly string[] = ['verifie', 'heuristique', 'declaratif', 'indicatif'];
const EFFORTS: readonly string[] = ['faible', 'moyen', 'fort'];

function estObjet(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
const estTexte = (x: unknown): x is string => typeof x === 'string';
const estTexteOuNull = (x: unknown): boolean => x === null || typeof x === 'string';
const estNombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function controleValide(c: unknown): boolean {
  return (
    estObjet(c) &&
    estTexte(c.id) &&
    estTexte(c.nom) &&
    estTexte(c.statut) &&
    STATUTS.includes(c.statut) &&
    estTexte(c.fiabilite) &&
    FIABILITES.includes(c.fiabilite) &&
    estTexte(c.detail) &&
    estTexteOuNull(c.preconisation) &&
    estTexteOuNull(c.ou) &&
    (c.effort === null || (estTexte(c.effort) && EFFORTS.includes(c.effort)))
  );
}

function domainesValides(x: unknown): boolean {
  if (!Array.isArray(x) || x.length !== IDS_DOMAINES.length) return false;
  const vus = new Set<string>();
  for (const d of x) {
    if (!estObjet(d) || !estTexte(d.id) || !IDS_DOMAINES.includes(d.id as IdDomaine) || !estTexte(d.limite)) return false;
    if (!Array.isArray(d.controles) || !d.controles.every(controleValide)) return false;
    vus.add(d.id);
  }
  return vus.size === IDS_DOMAINES.length;
}

function precedentValide(x: unknown): boolean {
  if (x === null) return true;
  if (!estObjet(x) || !estTexte(x.date) || !estTexte(x.commit) || !estObjet(x.scores)) return false;
  return Object.entries(x.scores).every(([id, v]) => IDS_DOMAINES.includes(id as IdDomaine) && estNombre(v));
}

function sobrieteValide(x: unknown): boolean {
  if (x === null) return true;
  return estObjet(x) && estNombre(x.poidsOuvertureOctets) && estNombre(x.ajoutMaxOctets) && estNombre(x.ecrans);
}

const ETATS_RGAA = Object.keys(LIBELLES_ETAT_RGAA);

function rgaaValide(x: unknown): boolean {
  if (x === undefined || x === null) return true;
  if (!estObjet(x) || !estTexte(x.referentiel) || !ETATS_RGAA.includes(x.etat as string)) return false;
  if (![x.total, x.conformes, x.nonConformes, x.nonApplicables, x.aTester].every(estNombre)) return false;
  if (!(x.taux === null || estNombre(x.taux))) return false;
  return (
    Array.isArray(x.nonConformites) &&
    x.nonConformites.every((n) => estObjet(n) && estTexte(n.numero) && typeof n.titre === 'string' && typeof n.commentaire === 'string')
  );
}

/** Contrôle de forme minimal d'un rapport lu dans un fichier : tout format différent de 1 est refusé. */
export function validerRapport(x: unknown): RapportIntegre | null {
  if (!estObjet(x) || x.format !== 1) return null;
  const valide =
    estTexte(x.date) &&
    estTexte(x.commit) &&
    typeof x.modifsNonCommitees === 'boolean' &&
    estTexte(x.application) &&
    estTexte(x.variante) &&
    estTexte(x.versionLivree) &&
    typeof x.livreAvecModifs === 'boolean' &&
    domainesValides(x.domaines) &&
    precedentValide(x.precedent) &&
    sobrieteValide(x.sobriete) &&
    rgaaValide(x.rgaa);
  return valide ? (x as unknown as RapportIntegre) : null;
}
