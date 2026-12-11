/**
 * Accès aux fichiers du socle par le serveur de l'application (variante V2). Même contrat que l'accès au dossier
 * partagé : le dépôt, les verrous, le journal et les sauvegardes du socle fonctionnent sans changement ; le serveur
 * les range dans sa base SQLite et vérifie les droits à chaque requête.
 */
import type { EntreeDossier, FichierTexte, StorageAdapter } from './adapter';
import { depuisOctets, normaliserChemin, segmentsFichier, versOctets } from './adapter';
import { ErreurStockage, TypeEntreeError } from './errors';
import type { SessionDistante } from './sessionDistante';

const CLE_JETON = 'socle.jeton-serveur';

/** Chemin d'un fichier (au moins un segment ; refuse les chemins dangereux). */
function cheminFichier(path: string): string {
  const { dossier, nom } = segmentsFichier(path);
  return [...dossier, nom].join('/');
}

/** Erreur renvoyée par le serveur (statut HTTP et message). */
export class ErreurServeur extends ErreurStockage {
  constructor(
    readonly statut: number,
    message: string,
  ) {
    super(message);
    this.name = 'ErreurServeur';
  }
}

type Fetch = typeof fetch;

interface StockageJeton {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
  removeItem(cle: string): void;
}

function stockageLocal(): StockageJeton | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Jeton de session du serveur, conservé sur le poste pour survivre à un rechargement de la page. */
export class JetonServeur {
  private valeur: string | null;

  constructor(private readonly stockage: StockageJeton | null = stockageLocal()) {
    try {
      this.valeur = stockage?.getItem(CLE_JETON) ?? null;
    } catch {
      this.valeur = null;
    }
  }

  lire(): string | null {
    return this.valeur;
  }

  definir(jeton: string | null): void {
    this.valeur = jeton;
    try {
      if (jeton) this.stockage?.setItem(CLE_JETON, jeton);
      else this.stockage?.removeItem(CLE_JETON);
    } catch {
      /* stockage indisponible : la session dure le temps de la page */
    }
  }
}

export class HttpAdapter implements StorageAdapter {
  readonly kind = 'http' as const;

  constructor(
    readonly jeton: JetonServeur = new JetonServeur(),
    private readonly base = '',
    private readonly requete: Fetch = (...args) => fetch(...args),
  ) {}

  private url(route: string, chemin: string): string {
    return `${this.base}/api/${route}?chemin=${encodeURIComponent(chemin)}`;
  }

  private entetes(contenu?: string): Record<string, string> {
    const e: Record<string, string> = {};
    const j = this.jeton.lire();
    if (j) e.Authorization = `Bearer ${j}`;
    if (contenu) e['Content-Type'] = contenu;
    return e;
  }

  private async appeler(route: string, chemin: string, init: RequestInit = {}): Promise<Response> {
    let rep: Response;
    try {
      rep = await this.requete(this.url(route, chemin), {
        ...init,
        headers: {
          ...this.entetes(init.body ? 'application/octet-stream' : undefined),
          ...(init.headers as Record<string, string> | undefined),
        },
      });
    } catch {
      throw new ErreurServeur(0, 'Le serveur de l’application est injoignable. Vérifiez le réseau puis réessayez.');
    }
    if (rep.status === 409) {
      const c = (await rep.json().catch(() => ({}))) as { chemin?: string; attendu?: 'file' | 'dir' };
      throw new TypeEntreeError(c.chemin ?? chemin, c.attendu ?? 'file');
    }
    if (rep.status === 401) throw new ErreurServeur(401, 'Votre session a expiré : reconnectez-vous.');
    if (rep.status === 403) throw new ErreurServeur(403, `Accès refusé par le serveur : ${chemin}.`);
    if (!rep.ok && rep.status !== 404)
      throw new ErreurServeur(rep.status, `Le serveur a refusé l’opération sur ${chemin} (${rep.status}).`);
    return rep;
  }

  async readText(path: string): Promise<FichierTexte | null> {
    const rep = await this.appeler('fichiers', cheminFichier(path));
    if (rep.status === 204 || rep.status === 404) return null;
    return { text: depuisOctets(new Uint8Array(await rep.arrayBuffer())), lastModified: Number(rep.headers.get('x-modifie') ?? 0) };
  }

  async readBinary(path: string): Promise<Uint8Array | null> {
    const rep = await this.appeler('fichiers', cheminFichier(path));
    if (rep.status === 204 || rep.status === 404) return null;
    return new Uint8Array(await rep.arrayBuffer());
  }

  async writeText(path: string, text: string): Promise<void> {
    await this.writeBinary(path, versOctets(text));
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    await this.appeler('fichiers', cheminFichier(path), { method: 'PUT', body: data });
  }

  async remove(path: string): Promise<void> {
    await this.appeler('fichiers', cheminFichier(path), { method: 'DELETE' });
  }

  async list(dir: string): Promise<EntreeDossier[]> {
    const rep = await this.appeler('dossiers', dir ? normaliserChemin(dir) : '');
    return rep.status === 404 ? [] : ((await rep.json()) as EntreeDossier[]);
  }

  async exists(path: string): Promise<boolean> {
    if (!normaliserChemin(path)) return true;
    const rep = await this.appeler('existe', normaliserChemin(path));
    return rep.status === 404 ? false : ((await rep.json()) as { existe: boolean }).existe;
  }

  async createIfAbsent(path: string, text: string): Promise<boolean> {
    const rep = await this.appeler('fichiers/creer-si-absent', cheminFichier(path), { method: 'POST', body: versOctets(text) });
    return ((await rep.json()) as { cree: boolean }).cree;
  }
}

/** Session auprès du serveur : le mot de passe est vérifié par le serveur, qui délivre un jeton. */
export class SessionServeur implements SessionDistante {
  constructor(
    private readonly jeton: JetonServeur,
    private readonly base = '',
    private readonly requete: Fetch = (...args) => fetch(...args),
  ) {}

  async ouvrir(login: string, motDePasse: string): Promise<boolean> {
    let rep: Response;
    try {
      rep = await this.requete(`${this.base}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, motDePasse }),
      });
    } catch {
      throw new ErreurServeur(0, 'Le serveur de l’application est injoignable. Vérifiez le réseau puis réessayez.');
    }
    if (!rep.ok) return false;
    this.jeton.definir(((await rep.json()) as { jeton: string }).jeton);
    return true;
  }

  /**
   * Installation (aucun compte sur le serveur) : jeton provisoire du poste qui installe. Il devient la session du
   * premier administrateur quand ce poste crée les comptes. `false` si le serveur est déjà installé.
   */
  async ouvrirInstallation(): Promise<boolean> {
    let rep: Response;
    try {
      rep = await this.requete(`${this.base}/api/session/installation`, { method: 'POST' });
    } catch {
      throw new ErreurServeur(0, 'Le serveur de l’application est injoignable. Vérifiez le réseau puis réessayez.');
    }
    if (!rep.ok) return false;
    this.jeton.definir(((await rep.json()) as { jeton: string }).jeton);
    return true;
  }

  /** État du serveur : `installation` tant qu'aucun compte n'existe. */
  async etat(): Promise<{ installation: boolean }> {
    try {
      const rep = await this.requete(`${this.base}/api/sante`);
      if (!rep.ok) throw new Error(String(rep.status));
      return (await rep.json()) as { installation: boolean };
    } catch {
      throw new ErreurServeur(0, 'Le serveur de l’application est injoignable. Vérifiez le réseau puis réessayez.');
    }
  }

  async fermer(): Promise<void> {
    const j = this.jeton.lire();
    this.jeton.definir(null);
    if (j)
      await this.requete(`${this.base}/api/session`, { method: 'DELETE', headers: { Authorization: `Bearer ${j}` } }).catch(
        () => undefined,
      );
  }

  ouverte(): boolean {
    return this.jeton.lire() !== null;
  }
}
