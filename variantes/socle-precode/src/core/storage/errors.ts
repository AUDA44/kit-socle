import { NOM_APPLICATION } from '@core/app/marque';
/**
 * Erreurs du stockage, avec des messages destinés à un utilisateur métier (jamais de pile technique).
 */

/** Classe commune : permet de reconnaître une erreur de stockage et d'afficher `message` tel quel. */
export class ErreurStockage extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Fichier JSON illisible ou non conforme au schéma : il n'est jamais écrasé. */
export class FichierInvalideError extends ErreurStockage {
  constructor(
    readonly fichier: string,
    /** Une ligne lisible par problème. */
    readonly erreurs: readonly string[],
    /** Ligne (1-based) de l'erreur de syntaxe JSON, si connue. */
    readonly ligne: number | null = null,
  ) {
    const ou = ligne !== null ? ` (ligne ${ligne})` : '';
    super(
      `${fichier} est illisible${ou} : ${erreurs[0] ?? 'contenu invalide'}${
        erreurs.length > 1 ? ` (et ${erreurs.length - 1} autre(s) problème(s))` : ''
      }. Le fichier n’a pas été modifié ; corrigez-le ou restaurez sa dernière copie valide.`,
    );
  }
}

/** Durée lisible « 4 min », « 35 s », « 2 h ». */
export function dureeLisible(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const reste = min % 60;
  return reste === 0 ? `${h} h` : `${h} h ${String(reste).padStart(2, '0')}`;
}

/** Le fichier est verrouillé par une autre session. */
export class VerrouOccupeError extends ErreurStockage {
  constructor(
    readonly fichier: string,
    /** Nom affichable du détenteur (« Hugo M. »). */
    readonly par: string,
    /** Horodatage ISO de la prise du verrou. */
    readonly depuis: string,
    maintenant: number = Date.now(),
    /** Poste du détenteur (« PC-0423 »), si connu. */
    readonly poste: string | null = null,
  ) {
    const debut = Date.parse(depuis);
    const duree = Number.isNaN(debut) ? '' : ` depuis ${dureeLisible(maintenant - debut)}`;
    const ou = poste ? ` (${poste})` : '';
    super(`${fichier} est verrouillé par ${par}${ou}${duree}. Réessayez dans quelques secondes.`);
  }
}

/** Une modification produirait un fichier non conforme au schéma : rien n'est écrit. */
export class DonneesInvalidesError extends ErreurStockage {
  constructor(
    readonly fichier: string,
    readonly erreurs: readonly string[],
  ) {
    super(
      `La modification de ${fichier} n’a pas été enregistrée : ${erreurs[0] ?? 'données invalides'}${
        erreurs.length > 1 ? ` (et ${erreurs.length - 1} autre(s) problème(s))` : ''
      }.`,
    );
  }
}

/** Aucune copie valide n'existe pour restaurer un fichier. */
export class AucuneCopieError extends ErreurStockage {
  constructor(readonly fichier: string) {
    super(`Aucune copie valide de ${fichier} n’a été trouvée. Corrigez le fichier à la main ou restaurez un instantané.`);
  }
}

/** Un instantané est incomplet ou altéré (empreinte SHA-256 différente) : il n'est pas restauré. */
export class InstantaneCorrompuError extends ErreurStockage {
  constructor(
    readonly instantane: string,
    readonly problemes: readonly string[],
  ) {
    super(
      `L’instantané ${instantane} est endommagé : ${problemes[0] ?? 'contenu illisible'}${
        problemes.length > 1 ? ` (et ${problemes.length - 1} autre(s) problème(s))` : ''
      }. Rien n’a été restauré ; choisissez un autre instantané.`,
    );
  }
}

/** Aucun instantané n'est antérieur à la date demandée. */
export class AucunInstantaneError extends ErreurStockage {
  constructor(readonly date: string) {
    const d = new Date(date);
    const lisible = Number.isNaN(d.getTime())
      ? date
      : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(d);
    super(`Aucun instantané n’existe avant le ${lisible} : impossible de reconstituer l’objet à cette date.`);
  }
}

/** Le fichier a été modifié par un autre poste entre la lecture et l'écriture. */
export class ConflitVersionError extends ErreurStockage {
  constructor(
    readonly fichier: string,
    readonly versionAttendue: number,
    readonly versionTrouvee: number,
  ) {
    super(
      `${fichier} a été modifié par un autre poste pendant votre saisie (version ${versionTrouvee} au lieu de ${versionAttendue}). Les données ont été rechargées ; recommencez la modification.`,
    );
  }
}

/** Le navigateur n'a pas (ou plus) l'autorisation d'accéder au dossier. */
export class PermissionRefuseeError extends ErreurStockage {
  constructor(readonly chemin: string | null = null) {
    super(
      chemin
        ? `Accès refusé à ${chemin}. Autorisez l’accès au dossier ${NOM_APPLICATION} ou vérifiez vos droits sur le dossier partagé.`
        : `Accès refusé au dossier ${NOM_APPLICATION}. Autorisez l’accès ou vérifiez vos droits sur le dossier partagé.`,
    );
  }
}

/** Un fichier occupe la place d'un dossier attendu, ou l'inverse. */
export class TypeEntreeError extends ErreurStockage {
  constructor(
    readonly chemin: string,
    readonly attendu: 'file' | 'dir',
  ) {
    super(
      attendu === 'file'
        ? `« ${chemin} » est un dossier alors qu’un fichier est attendu.`
        : `« ${chemin} » est un fichier alors qu’un dossier est attendu.`,
    );
  }
}

/** Numéro de ligne (1-based) d'une position dans un texte. */
export function ligneDePosition(texte: string, position: number): number {
  let ligne = 1;
  const fin = Math.min(Math.max(0, position), texte.length);
  for (let i = 0; i < fin; i++) if (texte.charCodeAt(i) === 10) ligne++;
  return ligne;
}

/** Ligne d'une erreur `JSON.parse`, d'après son message (formats V8 « line N » ou « position N »). */
export function ligneErreurJson(texte: string, erreur: unknown): number | null {
  const message = erreur instanceof Error ? erreur.message : String(erreur);
  const parLigne = /line (\d+)/i.exec(message);
  if (parLigne?.[1]) return Number(parLigne[1]);
  const parPosition = /position (\d+)/i.exec(message);
  if (parPosition?.[1]) return ligneDePosition(texte, Number(parPosition[1]));
  if (/unexpected end/i.test(message)) return ligneDePosition(texte, texte.length);
  const position = positionDepuisExtrait(texte, message);
  return position === null ? null : ligneDePosition(texte, position);
}

/** V8 récent : `Unexpected token ',', ..."extrait" is not valid JSON` (extrait = 10 car. avant/après). */
function positionDepuisExtrait(texte: string, message: string): number | null {
  const correspondance = /(\.\.\.)?"([\s\S]*?)"(\.\.\.)? is not valid JSON$/.exec(message);
  if (!correspondance) return null;
  const tronqueAvant = correspondance[1] !== undefined;
  const coeur = correspondance[2] ?? '';
  const debut = texte.indexOf(coeur);
  if (debut < 0) return null;
  if (tronqueAvant) return debut + 10;
  const jeton = /Unexpected token '([\s\S])'/.exec(message)?.[1];
  const ici = jeton === undefined ? -1 : texte.indexOf(jeton, debut);
  return ici < 0 ? debut : ici;
}

/** `JSON.parse` qui lève `FichierInvalideError` (avec la ligne) au lieu d'une `SyntaxError`. */
export function analyserJson(texte: string, fichier: string): unknown {
  try {
    return JSON.parse(texte) as unknown;
  } catch (e) {
    const ligne = ligneErreurJson(texte, e);
    throw new FichierInvalideError(fichier, ['syntaxe JSON incorrecte'], ligne);
  }
}
