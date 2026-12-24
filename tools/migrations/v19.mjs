// Adaptation v19. Rôles, sections du menu et mot « projet » passent dans src/parametres.ts (fichier de l'application, jamais
// mis à jour ensuite). Pour une application qui avait adapté ces valeurs dans les fichiers du socle, la migration les relit
// dans ces fichiers (tant qu'ils sont en conflit, ils gardent la version de l'application), écrit src/parametres.ts, puis
// résout avec la version du kit les conflits de ces fichiers qui ne portaient que sur ces valeurs ou des commentaires.
// Tout autre conflit reste à arbitrer.
import { ajouterRoleQualite } from './v21.mjs';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

/** Valeurs du kit par défaut (identiques à src/parametres.ts livré). */
export const DEFAUTS = {
  roles: [
    { code: 'admin', libelle: 'Administrateur', alias: ['administrateur'] },
    {
      code: 'gestionnaire',
      libelle: 'Gestionnaire',
      alias: ['chef_projet', 'chef projet', 'chef de projet', 'responsable'],
      gereLesDonnees: true,
      voitAdministration: true,
    },
    { code: 'contributeur', libelle: 'Contributeur', alias: ['equipe', 'équipe', 'recetteur'], voitAdministration: true },
    { code: 'lecteur', libelle: 'Lecteur', voitAdministration: true, sansDroitDeResponsable: true },
  ],
  roleParDefaut: 'lecteur',
  anciensCodes: { chef_projet: 'gestionnaire', equipe: 'contributeur', recetteur: 'contributeur' },
  sections: ['Accueil', 'Métier', 'Données'],
  mot: { singulier: 'projet', pluriel: 'projets', feminin: false },
};

/** Fichiers du socle dont les valeurs passent dans src/parametres.ts. */
export const FICHIERS_PARAMETRES = [
  'src/core/domain/types.ts',
  'src/core/domain/schemas.ts',
  'src/core/auth/domain/comptes.ts',
  'src/core/auth/permissions.ts',
  'src/core/registry/types.ts',
  'src/core/app/socle.ts',
  'src/core/app/Shell.tsx',
  'src/modules/admin/module.ts',
  'src/modules/admin/domain/importMasse.ts',
  'src/modules/admin/ui/Page.tsx',
];

const chaines = (t) => [...t.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2]);
const lire = (racine, f) => (existsSync(join(racine, f)) ? readFileSync(join(racine, f), 'utf8') : null);

/**
 * Relit les valeurs propres à l'application dans les fichiers du socle (versions de l'application) ; `null` pour une
 * valeur introuvable (la valeur du kit s'applique). `fichiers` : chemin → texte.
 */
export function extraireValeurs(fichiers) {
  const v = {};
  const types = fichiers['src/core/domain/types.ts'];
  const role = types && /export type Role = ((?:\s*\|?\s*'[^']+')+);/.exec(types);
  const codes = role ? chaines(role[1]) : null;
  const comptes = fichiers['src/core/auth/domain/comptes.ts'];
  const libelles = {};
  const bloc = comptes && /LIBELLES_ROLES[^=]*=\s*\{([\s\S]*?)\n\};/.exec(comptes);
  if (bloc) for (const m of bloc[1].matchAll(/^\s*([a-z][\w-]*)\s*:\s*(['"])(.*?)\2/gm)) libelles[m[1]] = m[3];
  const ordre = comptes && /export const ROLES: readonly Role\[\] = \[([^\]]*)\]/.exec(comptes);
  const listeCodes = ordre ? chaines(ordre[1]) : codes;
  const listeDans = (f, motif) => {
    const t = fichiers[f];
    const m = t && motif.exec(t);
    return m ? chaines(m[1]) : null;
  };
  const gestion = listeDans('src/core/app/socle.ts', /id: 'donnees\.verrous'[^\n]*roles: \[([^\]]*)\]/);
  const administration = listeDans('src/modules/admin/module.ts', /roles: \[([^\]]*)\],\s*\n[^\n]*\n?\s*\{ id: 'listes\.modifier'/);
  const alias = {};
  const imp = fichiers['src/modules/admin/domain/importMasse.ts'];
  if (imp) for (const m of imp.matchAll(/\{ valeur: '([^']+)', alias: \[([^\]]*)\] \}/g)) alias[m[1]] = chaines(m[2]);
  const permissions = fichiers['src/core/auth/permissions.ts'];
  const listeSans = permissions && /ROLES_SANS_EXCEPTION_PROPRIETAIRE[^=]*=\s*\[([^\]]*)\]/.exec(permissions);
  const roleSans = permissions && /role !== '([^']+)' &&/.exec(permissions);
  const sansResponsable = listeSans ? chaines(listeSans[1]) : roleSans ? [roleSans[1]] : null;
  if (listeCodes) {
    v.roles = listeCodes.map((code) => {
      const libelle = libelles[code] ?? DEFAUTS.roles.find((r) => r.code === code)?.libelle ?? code;
      const autres = (alias[code] ?? []).filter((a) => a !== code && a.toLowerCase() !== libelle.toLowerCase());
      return {
        code,
        libelle,
        ...(autres.length ? { alias: autres } : {}),
        ...(code !== 'admin' && gestion?.includes(code) ? { gereLesDonnees: true } : {}),
        ...(code !== 'admin' && (administration ?? listeCodes).includes(code) ? { voitAdministration: true } : {}),
        ...((sansResponsable ?? ['lecteur']).includes(code) ? { sansDroitDeResponsable: true } : {}),
      };
    });
    v.roleParDefaut = listeCodes.includes('lecteur') ? 'lecteur' : listeCodes[listeCodes.length - 1];
  }
  const schemas = fichiers['src/core/domain/schemas.ts'];
  const anciens = schemas && /ANCIENS_ROLES[^=]*=\s*\{([\s\S]*?)\};/.exec(schemas);
  if (anciens) {
    v.anciensCodes = {};
    for (const m of anciens[1].matchAll(/^\s*([a-z][\w-]*)\s*:\s*'([^']+)'/gm)) v.anciensCodes[m[1]] = m[2];
  }
  const sections = listeDans('src/core/registry/types.ts', /export const SECTIONS_MENU = \[([^\]]*)\]/);
  if (sections) v.sections = sections;
  const shell = fichiers['src/core/app/Shell.tsx'];
  const pluriel =
    shell &&
    /aria-label="([^"{]+)"\s*\n?[^\n]*\n?/.exec(
      shell.slice(shell.indexOf('role="menu"') - 400 > 0 ? shell.indexOf('role="menu"') - 400 : 0),
    );
  const singulier = shell && /<span className="sr-only">([^<{:]+) : <\/span>/.exec(shell);
  if (singulier && singulier[1].trim().toLowerCase() !== 'projet') {
    const s = singulier[1].trim().toLowerCase();
    const p = pluriel && pluriel[1].trim().toLowerCase().startsWith(s) ? pluriel[1].trim().toLowerCase() : `${s}s`;
    v.mot = { singulier: s, pluriel: p, feminin: false };
  }
  return v;
}

const q = (t) => {
  const s = String(t).replace(/\\/g, '\\\\');
  return s.includes("'") && !s.includes('"') ? `"${s}"` : `'${s.replace(/'/g, "\\'")}'`;
};

/** Texte de src/parametres.ts pour ces valeurs (mêmes commentaires que le fichier du kit). */
export function texteParametres(valeurs = {}) {
  const v = { ...DEFAUTS, ...valeurs };
  const role = (r) => {
    const champs = [`code: ${q(r.code)}`, `libelle: ${q(r.libelle)}`];
    if (r.alias?.length) champs.push(`alias: [${r.alias.map(q).join(', ')}]`);
    for (const d of ['gereLesDonnees', 'voitAdministration', 'sansDroitDeResponsable']) if (r[d]) champs.push(`${d}: true`);
    const ligne = `  { ${champs.join(', ')} },`;
    return ligne.length <= 120 ? ligne : `  {\n${champs.map((c) => `    ${c},`).join('\n')}\n  },`;
  };
  const anciens = Object.entries(v.anciensCodes);
  return `/**
 * Paramètres de l'application, fixés au cadrage : rôles, sections du menu, mot qui désigne un « projet ».
 *
 * Ce fichier appartient à l'application : la mise à jour du kit ne le modifie jamais. Le socle le lit au démarrage et
 * refuse de démarrer s'il est incohérent (\`verifierParametres\`). Les valeurs ci-dessous sont celles du kit par défaut.
 */

/** Un rôle : code stocké dans les comptes (jamais renommé une fois en service), libellé affiché, autres noms acceptés à l'import. */
export interface DefinitionRole {
  readonly code: string;
  readonly libelle: string;
  /** Autres façons de l'écrire dans un fichier de comptes importé (en minuscules). */
  readonly alias?: readonly string[];
  /** Peut forcer un verrou, restaurer une copie et modifier les listes de valeurs (l'administrateur le peut toujours). */
  readonly gereLesDonnees?: boolean;
  /** Voit l'écran Administration en lecture (l'administrateur le voit toujours). */
  readonly voitAdministration?: boolean;
  /** Aucun droit de responsable : ne modifie jamais un objet au seul titre de la personne liée au compte (ex. lecteur). */
  readonly sansDroitDeResponsable?: boolean;
}

/** Rôles, du plus large au plus restreint. \`admin\` est obligatoire. */
export const ROLES_APPLICATION = [
${v.roles.map(role).join('\n')}
] as const satisfies readonly DefinitionRole[];

/** Rôle donné quand rien n'est précisé (import de comptes) : le plus restreint en général. */
export const ROLE_PAR_DEFAUT = ${q(v.roleParDefaut)} satisfies (typeof ROLES_APPLICATION)[number]['code'];

/** Anciens codes de rôle encore présents dans des fichiers de comptes, relus vers un code actuel. */
export const ANCIENS_CODES_ROLES: Readonly<Record<string, (typeof ROLES_APPLICATION)[number]['code']>> = {${
    anciens.length ? `\n${anciens.map(([a, b]) => `  ${a}: ${q(b)},`).join('\n')}\n` : ''
  }};

/** Sections du menu latéral, dans l'ordre d'affichage. « Accueil » et « Données » sont utilisées par le socle. */
export const SECTIONS_MENU = [${v.sections.map(q).join(', ')}] as const;

/**
 * Mot qui désigne un « projet » du socle (l'espace de données dont un compte a les droits), dans le sélecteur du menu
 * et l'administration. Ex. pour une agence : \`{ singulier: 'espace', pluriel: 'espaces', feminin: false }\`.
 */
export const MOT_PROJET = { singulier: ${q(v.mot.singulier)}, pluriel: ${q(v.mot.pluriel)}, feminin: ${v.mot.feminin} } as const;
`;
}

// ───────────── Résolution des conflits qui ne portaient que sur ces valeurs ─────────────

const COMMENTAIRE = /^\s*(\/\/|\/\*|\*|\{\s*\/\*)/;
/** Syntaxe seule (accolades, crochets, balise JSX sans contenu). */
const SYNTAXE = /^([}\])>,;({]*|<\/?[A-Za-z][^>{}]*>)$/;
/** Noms des listes de rôles écrites en dur dans les fichiers du socle avant la v19. */
const ANCIENNES_LISTES = /ANCIENS_ROLES|roleSchema|ROLES_IMPORT|ROLES_SANS_EXCEPTION_PROPRIETAIRE|LIBELLES_ROLES|\bROLES\b|SECTIONS_MENU/;
/** Lignes du kit qui lisent les paramètres (remplacent des valeurs écrites en dur). */
const LIT_LES_PARAMETRES =
  /parametres|ROLES_APPLICATION|ROLE_PAR_DEFAUT|ROLES_GESTION_DONNEES|ROLES_ADMINISTRATION|ROLES_SANS_DROIT_DE_RESPONSABLE|ANCIENS_CODES_ROLES|CODES_ROLES|SECTIONS_MENU|motProjet|deProjet|DefinitionRole|definition\b|verifierParametres|avecDrapeau|LIBELLES_ROLES|ROLES\b|Record<Role/;

/** Lignes différentes entre deux textes (plus longue sous-suite commune, lignes sans blancs autour). */
export function lignesDifferentes(a, b) {
  // Un commentaire en fin de ligne ne compte pas.
  const norme = (l) => l.trim().replace(/([;,)\]}])\s*\/\/.*$/, '$1');
  const x = a.split('\n').map(norme);
  const y = b.split('\n').map(norme);
  const n = x.length;
  const m = y.length;
  if (n * m > 4_000_000) return null;
  const t = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const seulA = [];
  const seulB = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      i++;
      j++;
    } else if (t[i + 1][j] >= t[i][j + 1]) seulA.push(x[i++]);
    else seulB.push(y[j++]);
  }
  return { application: [...seulA, ...x.slice(i)].filter(Boolean), kit: [...seulB, ...y.slice(j)].filter(Boolean) };
}

/**
 * Vrai si la version de l'application ne diffère de celle du kit que par des commentaires et par les valeurs désormais
 * dans src/parametres.ts : chaque ligne propre à l'application est un commentaire ou contient une de ces valeurs ;
 * chaque ligne propre au kit est un commentaire, un import ou lit les paramètres.
 */
export function seulementDesParametres(application, kit, valeurs) {
  const d = lignesDifferentes(application, kit);
  if (!d) return false;
  const mots = new Set();
  for (const r of valeurs.roles ?? []) for (const w of [r.code, r.libelle]) mots.add(w);
  for (const s of valeurs.sections ?? []) mots.add(s);
  if (valeurs.mot)
    for (const w of [valeurs.mot.singulier, valeurs.mot.pluriel]) for (const x of [w, w[0].toUpperCase() + w.slice(1)]) mots.add(x);
  for (const a of Object.keys(valeurs.anciensCodes ?? {})) mots.add(a);
  const contientValeur = (l) => [...mots].some((w) => w && l.includes(w));
  return (
    d.application.every(
      (l) => COMMENTAIRE.test(l) || /^import\b/.test(l) || SYNTAXE.test(l) || ANCIENNES_LISTES.test(l) || contientValeur(l),
    ) &&
    d.kit.every((l) => COMMENTAIRE.test(l) || /^import\b/.test(l) || SYNTAXE.test(l) || LIT_LES_PARAMETRES.test(l) || /\br\.code\b/.test(l))
  );
}

function fichiersKit(dossier, racine = dossier, out = []) {
  if (!existsSync(dossier)) return out;
  for (const e of readdirSync(dossier)) {
    const p = join(dossier, e);
    if (statSync(p).isDirectory()) fichiersKit(p, racine, out);
    else if (e.endsWith('.kit')) out.push(relative(racine, p).split(sep).join('/').slice(0, -'.kit'.length));
  }
  return out;
}

function nettoyer(dossier, racineConflits) {
  for (let d = dossier; d.startsWith(racineConflits); d = dirname(d)) {
    if (!existsSync(d) || readdirSync(d).length) return;
    rmSync(d, { recursive: true, force: true });
  }
}

export async function migrer({ racine, journal }) {
  const conflits = join(racine, '.kit', 'conflits');
  const enConflit = new Set(fichiersKit(conflits));
  // Versions de l'application des fichiers encore en conflit (les autres ont déjà la version du kit).
  const fichiers = {};
  for (const f of FICHIERS_PARAMETRES) if (enConflit.has(f)) fichiers[f] = lire(racine, f);
  const valeurs = extraireValeurs(fichiers);
  const cible = join(racine, 'src', 'parametres.ts');
  const actuel = lire(racine, 'src/parametres.ts');
  const parDefaut = texteParametres();
  const propre = texteParametres(valeurs);
  // Depuis la v21, le fichier du kit porte aussi le rôle « qualite » (ajouté ensuite par la migration v21) : c'est encore le
  // fichier par défaut, à remplacer par les valeurs de l'application.
  const estDefaut = actuel === parDefaut || actuel === ajouterRoleQualite(parDefaut);
  if (actuel === null || (estDefaut && propre !== parDefaut)) {
    writeFileSync(cible, propre);
    journal(
      propre === parDefaut
        ? 'src/parametres.ts créé avec les valeurs du kit (rôles, sections du menu, mot « projet ») : à adapter au besoin.'
        : `src/parametres.ts écrit avec les valeurs de l’application (${Object.keys(valeurs).join(', ')}) relues dans les fichiers du socle : à relire.`,
    );
  }
  // Un nom exporté par la version de l'application et absent de celle du kit, encore importé ailleurs : conflit gardé.
  const sources = [];
  const parcourir = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) parcourir(p);
      else if (/\.(tsx?|m?js)$/.test(e)) sources.push([relative(racine, p).split(sep).join('/'), readFileSync(p, 'utf8')]);
    }
  };
  parcourir(join(racine, 'src'));
  const exportes = (t) =>
    new Set([
      ...[...t.matchAll(/export (?:const|function|type|interface|class) (\w+)/g)].map((m) => m[1]),
      ...[...t.matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap((m) =>
        m[1].split(',').map((n) =>
          n
            .trim()
            .split(/\s+as\s+/)
            .pop(),
        ),
      ),
    ]);
  const encoreImporte = (chemin, application, kit) => {
    const perdus = [...exportes(application)].filter((n) => !exportes(kit).has(n));
    return perdus.some((n) => sources.some(([f, t]) => f !== chemin && new RegExp(`import[^;]*\\b${n}\\b[^;]*from`).test(t)));
  };
  const resolus = [];
  for (const chemin of FICHIERS_PARAMETRES) {
    if (!enConflit.has(chemin)) continue;
    const local = join(racine, chemin);
    const kit = join(conflits, `${chemin}.kit`);
    if (!existsSync(local)) continue;
    const versionKit = readFileSync(kit, 'utf8');
    const versionApplication = readFileSync(local, 'utf8');
    if (!seulementDesParametres(versionApplication, versionKit, { ...valeurs, roles: valeurs.roles ?? DEFAUTS.roles })) continue;
    if (encoreImporte(chemin, versionApplication, versionKit)) continue;
    writeFileSync(local, versionKit);
    rmSync(kit, { force: true });
    rmSync(join(conflits, `${chemin}.fusion`), { force: true });
    nettoyer(dirname(kit), conflits);
    resolus.push(chemin);
  }
  if (resolus.length)
    journal(
      `${resolus.length} conflit(s) résolu(s) avec la version du kit (seuls des commentaires et les valeurs désormais dans src/parametres.ts différaient : ignorer l’étape « Arbitrer » pour eux) : ${resolus.join(', ')}.`,
    );
  journal(
    'rôles, sections du menu et mot « projet » se règlent désormais dans src/parametres.ts (jamais modifié par une mise à jour) : ne plus les changer dans les fichiers du socle.',
  );
}
