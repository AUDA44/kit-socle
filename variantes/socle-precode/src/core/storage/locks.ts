/**
 * Verrous par fichier (D03, SECURITY_BACKUP §Verrous) : `_locks/<collection>.lock` créé par `createIfAbsent`,
 * valable 30 s, renouvelé toutes les 10 s tant que l'écriture dure ; un verrou expiré est repris ;
 * un verrou détenu par une autre session est attendu jusqu'à 5 s puis signalé (`VerrouOccupeError`).
 * Le déverrouillage forcé est tracé au journal (action `unlock`).
 */
import { valider, verrouSchema } from '@core/domain/schemas';
import type { Verrou } from '@core/domain/types';
import { idAleatoire } from '@core/domain/ids';
import { joindreChemin, serialiserJson, type StorageAdapter } from './adapter';
import { analyserJson, VerrouOccupeError } from './errors';
import type { Identite } from './identite';
import type { Journal } from './journal';

export const DUREE_VERROU_MS = 30_000;
export const RENOUVELLEMENT_VERROU_MS = 10_000;
export const ATTENTE_VERROU_MAX_MS = 5_000;
export const INTERVALLE_ATTENTE_VERROU_MS = 250;

/** Contenu d'un fichier `.lock` : champs de DATA_MODEL + nom affichable et jeton unique de prise. */
export interface ContenuVerrou extends Verrou {
  nom?: string;
  jeton?: string;
}

/** Fichier protégé : dossier technique (qui contient `_locks/`), nom du verrou, libellé pour les messages. */
export interface CibleVerrou {
  dossier: string;
  nom: string;
  fichier: string;
}

export interface EtatVerrou {
  chemin: string;
  /** `null` si le fichier `.lock` est illisible. */
  contenu: ContenuVerrou | null;
  texte: string;
  lastModified: number;
  expire: boolean;
}

export interface InfoAttenteVerrou {
  cible: CibleVerrou;
  verrou: ContenuVerrou | null;
  ecouleMs: number;
}

export interface OptionsVerrous {
  /** Horloge (ms) ; `Date.now` par défaut. */
  horloge?: () => number;
  dureeMs?: number;
  renouvellementMs?: number;
  attenteMaxMs?: number;
  intervalleMs?: number;
  /** Appelé à chaque tour d'attente active (indicateur « en attente du verrou »). */
  onAttente?: (info: InfoAttenteVerrou) => void;
}

export interface VerrouDetenu {
  cible: CibleVerrou;
  contenu: ContenuVerrou;
  /** Vrai si le verrou a été repris ou forcé par une autre session pendant qu'on le détenait. */
  perdu(): boolean;
}

export function cheminVerrou(cible: CibleVerrou): string {
  return joindreChemin(cible.dossier, '_locks', `${cible.nom}.lock`);
}

const attendre = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Nom affichable du détenteur d'un verrou. */
export function detenteur(verrou: ContenuVerrou | null): string {
  if (!verrou) return 'un autre poste';
  return verrou.nom && verrou.nom.trim() !== '' ? verrou.nom : verrou.user;
}

export class GestionnaireVerrous {
  private readonly horloge: () => number;
  private readonly dureeMs: number;
  private readonly renouvellementMs: number;
  private readonly attenteMaxMs: number;
  private readonly intervalleMs: number;

  constructor(
    private readonly adapter: StorageAdapter,
    private readonly identite: Identite,
    private readonly options: OptionsVerrous = {},
  ) {
    this.horloge = options.horloge ?? Date.now;
    this.dureeMs = options.dureeMs ?? DUREE_VERROU_MS;
    this.renouvellementMs = options.renouvellementMs ?? RENOUVELLEMENT_VERROU_MS;
    this.attenteMaxMs = options.attenteMaxMs ?? ATTENTE_VERROU_MAX_MS;
    this.intervalleMs = options.intervalleMs ?? INTERVALLE_ATTENTE_VERROU_MS;
  }

  /** État du verrou d'un fichier, `null` s'il n'est pas verrouillé. */
  async lire(cible: CibleVerrou): Promise<EtatVerrou | null> {
    const chemin = cheminVerrou(cible);
    const lu = await this.adapter.readText(chemin);
    if (!lu) return null;
    let contenu: ContenuVerrou | null = null;
    try {
      const r = valider(verrouSchema, analyserJson(lu.text, chemin));
      if (r.ok) contenu = r.donnees as ContenuVerrou;
    } catch {
      contenu = null;
    }
    const maintenant = this.horloge();
    // Verrou illisible : considéré expiré 30 s après sa dernière modification.
    const echeance = contenu ? Date.parse(contenu.expiresAt) : lu.lastModified + this.dureeMs;
    return { chemin, contenu, texte: lu.text, lastModified: lu.lastModified, expire: echeance <= maintenant };
  }

  private nouveauContenu(): ContenuVerrou {
    const maintenant = this.horloge();
    return {
      user: this.identite.user,
      nom: this.identite.nom,
      poste: this.identite.poste,
      session: this.identite.session,
      since: new Date(maintenant).toISOString(),
      expiresAt: new Date(maintenant + this.dureeMs).toISOString(),
      jeton: idAleatoire('v'),
    };
  }

  /** Supprime le verrou seulement s'il n'a pas changé depuis `etat` (évite d'effacer une prise concurrente). */
  private async supprimerSiInchange(etat: EtatVerrou): Promise<void> {
    const encore = await this.adapter.readText(etat.chemin);
    if (encore && encore.text === etat.texte) await this.adapter.remove(etat.chemin);
  }

  /** Prend le verrou (attente active jusqu'à `attenteMaxMs`) ; lève `VerrouOccupeError` au-delà. */
  async acquerir(cible: CibleVerrou): Promise<VerrouDetenu> {
    const chemin = cheminVerrou(cible);
    const debut = this.horloge();
    for (;;) {
      const contenu = this.nouveauContenu();
      if (await this.adapter.createIfAbsent(chemin, serialiserJson(contenu))) {
        const relu = await this.lire(cible);
        if (relu?.contenu?.jeton === contenu.jeton) return this.demarrerRenouvellement(cible, contenu);
      } else {
        const existant = await this.lire(cible);
        if (existant) {
          const memeSession = existant.contenu?.session === this.identite.session;
          if (existant.expire || memeSession) {
            await this.supprimerSiInchange(existant);
            continue;
          }
          const ecouleMs = this.horloge() - debut;
          if (ecouleMs >= this.attenteMaxMs) {
            const v = existant.contenu;
            throw new VerrouOccupeError(
              cible.fichier,
              detenteur(v),
              v?.since ?? new Date(existant.lastModified).toISOString(),
              this.horloge(),
              v?.poste ?? null,
            );
          }
          this.options.onAttente?.({ cible, verrou: existant.contenu, ecouleMs });
        }
      }
      await attendre(this.intervalleMs);
    }
  }

  private demarrerRenouvellement(cible: CibleVerrou, contenu: ContenuVerrou): VerrouDetenu & { arreter(): void } {
    let perdu = false;
    let courant = contenu;
    const chemin = cheminVerrou(cible);
    const minuterie = setInterval(() => {
      void (async () => {
        try {
          const etat = await this.lire(cible);
          if (etat?.contenu?.jeton !== courant.jeton) {
            perdu = true;
            clearInterval(minuterie);
            return;
          }
          courant = { ...courant, expiresAt: new Date(this.horloge() + this.dureeMs).toISOString() };
          await this.adapter.writeText(chemin, serialiserJson(courant));
        } catch {
          // Échec ponctuel (réseau) : le prochain tour réessaiera ; au pire le verrou expire.
        }
      })();
    }, this.renouvellementMs);
    return {
      cible,
      get contenu() {
        return courant;
      },
      perdu: () => perdu,
      arreter: () => clearInterval(minuterie),
    };
  }

  /** Libère le verrou s'il nous appartient encore. */
  async liberer(verrou: VerrouDetenu): Promise<void> {
    (verrou as Partial<{ arreter(): void }>).arreter?.();
    const etat = await this.lire(verrou.cible);
    if (etat && etat.contenu?.jeton === verrou.contenu.jeton) await this.adapter.remove(etat.chemin);
  }

  /** Exécute `fn` sous verrou ; le verrou est toujours libéré, même en cas d'erreur. */
  async withLock<T>(cible: CibleVerrou, fn: (verrou: VerrouDetenu) => Promise<T>): Promise<T> {
    const verrou = await this.acquerir(cible);
    try {
      return await fn(verrou);
    } finally {
      await this.liberer(verrou);
    }
  }

  /**
   * Déverrouillage forcé (admin, chef de projet) : supprime le `.lock` et trace l'action `unlock` au journal
   * (avant = verrou supprimé). Sans risque : l'écriture de l'autre poste échouera au contrôle de version et sera rejouée.
   * Renvoie le verrou supprimé, `null` s'il n'y en avait pas.
   */
  async forceUnlock(cible: CibleVerrou, journal: Journal, motif?: string): Promise<ContenuVerrou | null> {
    const etat = await this.lire(cible);
    if (!etat) return null;
    await this.adapter.remove(etat.chemin);
    await journal.ajouter([
      {
        ts: new Date(this.horloge()).toISOString(),
        user: this.identite.user,
        collection: cible.nom,
        id: cible.fichier,
        action: 'unlock',
        avant: etat.contenu ? { ...etat.contenu } : { texte: etat.texte },
        apres: null,
        ...(motif ? { motif } : {}),
      },
    ]);
    return etat.contenu;
  }

  /** Verrous présents dans `<dossier>/_locks` (écran Administration › Données). */
  async lister(dossier: string): Promise<(EtatVerrou & { nom: string })[]> {
    const entrees = await this.adapter.list(joindreChemin(dossier, '_locks'));
    const resultat: (EtatVerrou & { nom: string })[] = [];
    for (const e of entrees) {
      if (e.kind !== 'file' || !e.name.endsWith('.lock')) continue;
      const nom = e.name.slice(0, -'.lock'.length);
      const etat = await this.lire({ dossier, nom, fichier: nom });
      if (etat) resultat.push({ ...etat, nom });
    }
    return resultat;
  }
}
