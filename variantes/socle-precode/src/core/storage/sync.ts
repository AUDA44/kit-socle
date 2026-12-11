/**
 * Synchronisation (ARCHITECTURE §Synchronisation) : toutes les 15 s et au retour sur l'onglet, le dépôt relit
 * le `lastModified` des fichiers ; les fichiers changés par un autre poste sont rechargés et un bandeau discret
 * résume les changements d'après le journal (« 3 changements par Hugo M. »).
 */
import type { LigneJournal } from '@core/domain/types';
import type { ChangementExterne, CleFichier, Depot } from './repository';

export const INTERVALLE_SYNCHRO_MS = 15_000;

export interface AuteurChangements {
  user: string;
  nom: string;
  nombre: number;
}

export interface ResumeChangements {
  /** Fichiers rechargés. */
  cles: CleFichier[];
  total: number;
  /** Auteurs, du plus actif au moins actif. */
  auteurs: AuteurChangements[];
  /** « 3 changements par Hugo M. » */
  texte: string;
}

/** Texte du bandeau : « 1 changement par Hugo M. », « 5 changements par Hugo M. et Camille R. ». */
export function texteResume(total: number, noms: readonly string[]): string {
  if (total <= 0) return '';
  const quantite = `${total} changement${total > 1 ? 's' : ''}`;
  if (noms.length === 0) return `${quantite} reçu${total > 1 ? 's' : ''}`;
  const visibles = noms.slice(0, 2);
  const restants = noms.length - visibles.length;
  const liste =
    restants > 0
      ? `${visibles.join(', ')} et ${restants} autre${restants > 1 ? 's' : ''}`
      : visibles.length === 2
        ? `${visibles[0]} et ${visibles[1]}`
        : (visibles[0] as string);
  return `${quantite} par ${liste}`;
}

/** Regroupe des lignes de journal par auteur. */
export function resumerLignes(
  lignes: readonly Pick<LigneJournal, 'user'>[],
  nomDe: (login: string) => string,
): { total: number; auteurs: AuteurChangements[]; texte: string } {
  const compte = new Map<string, number>();
  for (const l of lignes) compte.set(l.user, (compte.get(l.user) ?? 0) + 1);
  const auteurs = [...compte.entries()]
    .map(([user, nombre]) => ({ user, nom: nomDe(user), nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr'));
  return {
    total: lignes.length,
    auteurs,
    texte: texteResume(
      lignes.length,
      auteurs.map((a) => a.nom),
    ),
  };
}

/**
 * Résumé des changements externes : lignes du journal de chaque fichier entre l'ancienne et la nouvelle date
 * de mise à jour ; à défaut (fichier modifié à la main), un changement par fichier attribué à `updatedBy`.
 */
export async function resumerChangements(
  depot: Depot,
  changements: readonly ChangementExterne[],
  nomDe: (login: string) => string,
): Promise<ResumeChangements> {
  const lignes: Pick<LigneJournal, 'user'>[] = [];
  for (const c of changements) {
    let trouvees: LigneJournal[] = [];
    try {
      const lecture = await depot.journal(c.cle).lire({ collection: c.cle, depuis: c.ancienUpdatedAt, jusqua: c.updatedAt });
      trouvees = lecture.lignes.filter((l) => l.ts !== c.ancienUpdatedAt && l.action !== 'unlock');
    } catch {
      trouvees = [];
    }
    if (trouvees.length > 0) lignes.push(...trouvees);
    else lignes.push({ user: c.updatedBy });
  }
  return { cles: changements.map((c) => c.cle), ...resumerLignes(lignes, nomDe) };
}

/** Cible des événements de visibilité (le `document` du navigateur). */
export interface CibleVisibilite {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', ecouteur: () => void): void;
  removeEventListener(type: 'visibilitychange', ecouteur: () => void): void;
}

export interface OptionsSynchronisation {
  depot: Depot;
  intervalleMs?: number;
  /** `document` par défaut (s'il existe). */
  visibilite?: CibleVisibilite | null;
  horloge?: () => number;
  nomDe?: (login: string) => string;
  onChangements?: (resume: ResumeChangements) => void;
  /** Après chaque vérification (réussie ou non) : alimente « synchro il y a 8 s ». */
  onVerification?: (etat: EtatSynchronisation) => void;
}

export interface EtatSynchronisation {
  /** Horodatage (ms) de la dernière vérification réussie. */
  derniere: number | null;
  /** Message de la dernière erreur (dossier inaccessible…), `null` si la vérification a réussi. */
  erreur: string | null;
}

export class Synchronisation {
  private minuterie: ReturnType<typeof setInterval> | null = null;
  private enCours: Promise<ResumeChangements | null> | null = null;
  private readonly horloge: () => number;
  private readonly intervalleMs: number;
  private readonly visibilite: CibleVisibilite | null;
  private etatCourant: EtatSynchronisation = { derniere: null, erreur: null };

  constructor(private readonly options: OptionsSynchronisation) {
    this.horloge = options.horloge ?? Date.now;
    this.intervalleMs = options.intervalleMs ?? INTERVALLE_SYNCHRO_MS;
    this.visibilite = options.visibilite !== undefined ? options.visibilite : typeof document === 'undefined' ? null : document;
  }

  get etat(): EtatSynchronisation {
    return this.etatCourant;
  }

  private readonly surVisibilite = () => {
    if (this.visibilite?.visibilityState === 'visible') void this.verifier();
  };

  demarrer(): void {
    if (this.minuterie !== null) return;
    this.minuterie = setInterval(() => {
      if (this.visibilite?.visibilityState === 'hidden') return;
      void this.verifier();
    }, this.intervalleMs);
    this.visibilite?.addEventListener('visibilitychange', this.surVisibilite);
  }

  arreter(): void {
    if (this.minuterie !== null) clearInterval(this.minuterie);
    this.minuterie = null;
    this.visibilite?.removeEventListener('visibilitychange', this.surVisibilite);
  }

  /** Vérifie maintenant (une seule vérification à la fois) ; renvoie le résumé s'il y a eu des changements. */
  verifier(): Promise<ResumeChangements | null> {
    if (this.enCours) return this.enCours;
    this.enCours = this.executer().finally(() => {
      this.enCours = null;
    });
    return this.enCours;
  }

  private async executer(): Promise<ResumeChangements | null> {
    const { depot, nomDe = (login: string) => login } = this.options;
    try {
      const changements = await depot.verifierChangements();
      this.etatCourant = { derniere: this.horloge(), erreur: null };
      this.options.onVerification?.(this.etatCourant);
      if (changements.length === 0) return null;
      const resume = await resumerChangements(depot, changements, nomDe);
      this.options.onChangements?.(resume);
      return resume;
    } catch (e) {
      this.etatCourant = { ...this.etatCourant, erreur: e instanceof Error ? e.message : String(e) };
      this.options.onVerification?.(this.etatCourant);
      return null;
    }
  }
}
