/**
 * Droits vérifiés par le serveur (V2). Le serveur ne connaît pas le métier : il protège les comptes,
 * l'administration et l'écriture par projet selon le rôle lu dans `_admin/users.json`.
 */
export const FICHIER_COMPTES = '_admin/users.json';
export const FICHIER_PROJETS = 'projets.json';
/** Dossiers techniques du dépôt pour le fichier des comptes (verrou, copies, journal) : écrits par toute session. */
const TECHNIQUES_ADMIN = /^_admin\/(_locks|_backups|_journal)\//;
/** Copies avant écriture du fichier des comptes : contenu imposé par le serveur pour un compte non administrateur. */
export const COPIES_COMPTES = /^_admin\/_backups\//;
/** Dossier des validations qualité (fichier, verrous, copies, journal) : écrit par l'administrateur et le rôle global « qualite ». */
export const DOSSIER_QUALITE = /^_qualite\//;
export const ROLE_QUALITE = 'qualite';
/** Fichier des validations qualité : en ajout seul pour un non-administrateur (voir `validationsEnAjoutSeul`). */
export const FICHIER_VALIDATIONS = '_qualite/validations.json';
/** Rôles qui n'écrivent jamais dans les données d'un projet. */
export const ROLES_SANS_ECRITURE_PROJET: readonly string[] = ['lecteur', ROLE_QUALITE];
/** Dossier des copies (ou l'une d'elles) : un compte non administrateur ne peut qu'y créer une copie nouvelle. */
export const DOSSIER_COPIES_COMPTES = /^_admin\/_backups(\/|$)/;
/** Journal du fichier des comptes : les empreintes y sont retirées par le serveur. */
export const JOURNAL_COMPTES = /^_admin\/_journal\//;

export interface Compte {
  login: string;
  actif: boolean;
  roles: Record<string, string>;
  hash?: string;
  sel?: string;
  iterations?: number;
  [champ: string]: unknown;
}

export interface FichierComptes {
  records: Compte[];
  [champ: string]: unknown;
}

export function lireComptes(texte: string | null): FichierComptes | null {
  if (!texte) return null;
  try {
    const v = JSON.parse(texte) as FichierComptes;
    return Array.isArray(v.records) ? v : null;
  } catch {
    return null;
  }
}

/** Installation : aucun compte encore créé, toutes les écritures sont permises (premier lancement). */
export function enInstallation(comptes: FichierComptes | null): boolean {
  return !comptes || comptes.records.length === 0;
}

export function estAdmin(compte: Compte): boolean {
  return compte.actif && compte.roles['*'] === 'admin';
}

/** Rôle d'un compte sur un projet (rôle propre au projet, sinon rôle global « * »). */
export function roleSur(compte: Compte, code: string): string | null {
  // Clé propre seulement : un code projet comme « constructor » ne doit pas lire une propriété héritée de l'objet.
  return (Object.hasOwn(compte.roles, code) ? compte.roles[code] : undefined) ?? compte.roles['*'] ?? null;
}

/** Code du projet d'un chemin `projets/<CODE>/…`, sinon `null`. */
export function projetDuChemin(chemin: string): string | null {
  const m = /^projets\/([^/]+)\//.exec(chemin);
  return m?.[1] ?? null;
}

/**
 * Lecture. Sans session : le fichier des comptes et la liste des projets, remplacés par `contenuSansSession`. Avec une session : les
 * fichiers communs et ceux des seuls projets où le compte a un rôle (moindre privilège, comme `peut_lire` en V3), jamais le contenu des
 * copies du fichier des comptes (réservé à l'administrateur). Le rôle « qualite » ne lit pas les données d'un projet (v22.2) : il ne voit
 * que les fichiers communs, dont `_qualite/`. Un rôle propre au projet l'emporte sur le rôle global, comme partout.
 */
export function peutLire(compte: Compte | null, chemin: string, installation: boolean): boolean {
  if (installation) return true;
  if (!compte?.actif) return chemin === FICHIER_COMPTES || chemin === FICHIER_PROJETS;
  if (estAdmin(compte)) return true;
  if (COPIES_COMPTES.test(chemin)) return false;
  const projet = projetDuChemin(chemin);
  return projet === null || lectureProjetPermise(compte, projet);
}

/** Lecture du contenu d'un projet par un compte actif non administrateur : un rôle sur le projet, autre que « qualite » (v22.2). */
export function lectureProjetPermise(compte: Compte, code: string): boolean {
  const role = roleSur(compte, code);
  return role !== null && role !== ROLE_QUALITE;
}

/** Journal du fichier des comptes : retire les empreintes des lignes (format ndjson du socle). */
export function nettoyerJournalComptes(texte: string): string {
  return texte
    .split('\n')
    .map((ligne) => {
      if (!ligne.trim()) return ligne;
      try {
        const l = JSON.parse(ligne) as Record<string, unknown>;
        for (const cle of ['avant', 'apres'] as const) {
          const v = l[cle];
          if (v && typeof v === 'object')
            l[cle] = {
              ...(v as Record<string, unknown>),
              hash: undefined,
              sel: undefined,
              iterations: undefined,
              versionAuthentification: undefined,
            };
        }
        return JSON.stringify(l);
      } catch {
        return ligne;
      }
    })
    .join('\n');
}

/** Lignes de journal ajoutées (ndjson) : toutes lisibles et écrites au nom de `login`. */
export function lignesDe(ajout: string, login: string): boolean {
  return ajout
    .split('\n')
    .filter((ligne) => ligne.trim())
    .every((ligne) => {
      try {
        return (JSON.parse(ligne) as { user?: unknown }).user === login;
      } catch {
        return false;
      }
    });
}

/** Écriture d'un fichier autre que celui des comptes (traité par `fusionnerEcritureComptes`). */
export function peutEcrire(compte: Compte | null, chemin: string, installation: boolean): boolean {
  if (installation) return true;
  if (!compte?.actif) return false;
  if (estAdmin(compte)) return true;
  if (TECHNIQUES_ADMIN.test(chemin)) return true;
  if (chemin.startsWith('_admin/') || chemin === FICHIER_PROJETS) return false;
  // Validations qualité (module Qualité, v21) : le rôle global « qualite » écrit ce seul dossier.
  if (DOSSIER_QUALITE.test(chemin)) return compte.roles['*'] === ROLE_QUALITE;
  const code = projetDuChemin(chemin);
  if (!code) return false;
  const role = roleSur(compte, code);
  return role !== null && !ROLES_SANS_ECRITURE_PROJET.includes(role);
}

/** Valeurs d'empreinte servies à la place des vraies (valides au schéma, ne correspondent à aucun mot de passe). */
export const EMPREINTE_MASQUEE = { hash: 'masque', sel: 'masque', iterations: 1 } as const;

/**
 * Écriture du fichier des comptes. L'administrateur écrit tel quel. Un autre compte ne change que sa propre fiche
 * (mot de passe, date de connexion, profil), jamais ses rôles ni son statut : les autres fiches sont reprises du
 * serveur (le navigateur n'en a reçu qu'une version masquée). Renvoie le texte à enregistrer, ou `null` si refusé.
 */
export function fusionnerEcritureComptes(compte: Compte | null, ancien: FichierComptes | null, texteNouveau: string): string | null {
  if (enInstallation(ancien) || (compte && estAdmin(compte))) return texteNouveau;
  const nouveau = lireComptes(texteNouveau);
  if (!nouveau) return null;
  if (!compte?.actif || !ancien) return null;
  const propre = nouveau.records.find((c) => c.login === compte.login);
  const avant = ancien.records.find((c) => c.login === compte.login);
  if (!propre || !avant) return null;
  const logins = (f: FichierComptes) =>
    f.records
      .map((c) => c.login)
      .sort()
      .join('|');
  if (logins(nouveau) !== logins(ancien)) return null;
  if (JSON.stringify(propre.roles) !== JSON.stringify(avant.roles) || propre.actif !== avant.actif) return null;
  // Les autres fiches doivent revenir telles que servies (masquées) : sinon refus explicite plutôt qu'une perte silencieuse
  // (un administrateur d'un seul projet ne gère pas les comptes en V2 : réservé à un administrateur de tous les projets).
  const masquee = (c: Compte) => JSON.stringify({ ...c, ...EMPREINTE_MASQUEE });
  for (const c of nouveau.records) {
    if (c.login === compte.login) continue;
    const serveur = ancien.records.find((a) => a.login === c.login);
    if (!serveur || masquee(c) !== masquee(serveur)) return null;
  }
  const records = ancien.records.map((c) => (c.login === compte.login ? propre : c));
  return JSON.stringify({ ...nouveau, records }, null, 2) + '\n';
}

/**
 * Sans session (écran de connexion) : ni la liste des comptes ni celle des projets ne sont exposées (RGPD), comme en V3.
 * Le fichier des comptes est remplacé par une fiche fictive inactive, la liste des projets par une liste vide.
 */
export function contenuSansSession(chemin: string, texte: string): string {
  let entete: Record<string, unknown> = {};
  try {
    entete = JSON.parse(texte) as Record<string, unknown>;
    delete entete.records;
  } catch {
    // Fichier illisible : entête vide.
  }
  const records =
    chemin === FICHIER_COMPTES
      ? [
          {
            login: 'compte-protege',
            personneId: null,
            nom: 'Compte protégé',
            actif: false,
            ...EMPREINTE_MASQUEE,
            doitChangerMotDePasse: false,
            roles: {},
            derniereConnexion: null,
          },
        ]
      : [];
  return JSON.stringify({ ...entete, records }, null, 2) + '\n';
}

/** Fichier des comptes servi à un compte : les empreintes des autres comptes sont masquées (sauf pour l'administrateur). */
export function expurgerComptes(texte: string, compte: Compte | null): string {
  const comptes = lireComptes(texte);
  if (!comptes || (compte && estAdmin(compte))) return texte;
  const records = comptes.records.map((c) => (compte && c.login === compte.login ? c : { ...c, ...EMPREINTE_MASQUEE }));
  return JSON.stringify({ ...comptes, records }, null, 2) + '\n';
}

/**
 * Validations qualité réécrites par un non-administrateur : chaque enregistrement déjà présent doit revenir à l'identique
 * (une réponse se corrige par une nouvelle réponse, jamais en effaçant l'ancienne). Faux si le nouveau texte est illisible.
 */
export function validationsEnAjoutSeul(ancien: string | null, nouveau: string): boolean {
  let suivant: { records?: unknown };
  try {
    suivant = JSON.parse(nouveau) as { records?: unknown };
  } catch {
    return false;
  }
  if (!Array.isArray(suivant.records)) return false;
  if (!ancien) return true;
  let avant: { records?: unknown };
  try {
    avant = JSON.parse(ancien) as { records?: unknown };
  } catch {
    return true;
  }
  if (!Array.isArray(avant.records)) return true;
  const parId = new Map<unknown, string>();
  for (const r of suivant.records as Record<string, unknown>[]) if (r && typeof r === 'object') parId.set(r.id, canonique(r));
  return (avant.records as Record<string, unknown>[]).every((r) => r && typeof r === 'object' && parId.get(r.id) === canonique(r));
}

/** JSON aux clés triées (égalité de contenu, indépendante de l'ordre des champs). */
function canonique(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonique).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonique((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v);
}
