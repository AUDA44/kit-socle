import type Database from 'better-sqlite3';

/** Entrée d'un dossier, au format de l'adaptateur de stockage du socle. */
export interface Entree {
  name: string;
  kind: 'file' | 'dir';
  lastModified?: number;
}

/** Accès aux fichiers rangés dans la table `fichiers` (chemins relatifs, séparés par `/`). */
export class Fichiers {
  private readonly db: Database.Database;
  private readonly horloge: () => number;

  constructor(db: Database.Database, horloge: () => number = Date.now) {
    this.db = db;
    this.horloge = horloge;
  }

  lire(chemin: string): { contenu: Buffer; modifie: number } | null {
    const ligne = this.db.prepare('SELECT contenu, modifie FROM fichiers WHERE chemin = ?').get(chemin) as
      { contenu: Buffer; modifie: number } | undefined;
    return ligne ?? null;
  }

  /** Écrit le fichier ; la date de modification avance toujours (détection des changements par les postes). */
  ecrire(chemin: string, contenu: Buffer): void {
    const avant = this.lire(chemin)?.modifie ?? 0;
    this.db
      .prepare(
        'INSERT INTO fichiers (chemin, contenu, modifie) VALUES (?, ?, ?) ON CONFLICT(chemin) DO UPDATE SET contenu = excluded.contenu, modifie = excluded.modifie',
      )
      .run(chemin, contenu, Math.max(this.horloge(), avant + 1));
  }

  /** Nature d'une entrée : fichier, dossier (préfixe d'au moins un fichier) ou absente. */
  nature(chemin: string): 'file' | 'dir' | null {
    if (!chemin) return 'dir';
    if (this.db.prepare('SELECT 1 FROM fichiers WHERE chemin = ?').get(chemin)) return 'file';
    return this.db.prepare("SELECT 1 FROM fichiers WHERE substr(chemin, 1, length(?) + 1) = ? || '/' LIMIT 1").get(chemin, chemin)
      ? 'dir'
      : null;
  }

  /** Conflit de nature pour écrire un fichier : `chemin` est un dossier, ou un de ses parents est un fichier. */
  conflitEcriture(chemin: string): { chemin: string; attendu: 'file' | 'dir' } | null {
    if (this.nature(chemin) === 'dir') return { chemin, attendu: 'file' };
    const segments = chemin.split('/');
    for (let i = 1; i < segments.length; i++) {
      const parent = segments.slice(0, i).join('/');
      if (this.nature(parent) === 'file') return { chemin: parent, attendu: 'dir' };
    }
    return null;
  }

  /** Crée le fichier s'il n'existe pas (atomique) ; `false` s'il existait déjà. */
  creerSiAbsent(chemin: string, contenu: Buffer): boolean {
    const r = this.db
      .prepare('INSERT OR IGNORE INTO fichiers (chemin, contenu, modifie) VALUES (?, ?, ?)')
      .run(chemin, contenu, this.horloge());
    return r.changes === 1;
  }

  /** Vrai si la suppression de `chemin` emporterait un fichier de journal du socle (`…/_journal/…`). */
  contientJournal(chemin: string): boolean {
    if (/(^|\/)_journal(\/|$)/.test(chemin)) return true;
    return (
      this.db
        .prepare(
          "SELECT 1 FROM fichiers WHERE substr(chemin, 1, length(?) + 1) = ? || '/' AND chemin LIKE '%/!_journal/%' ESCAPE '!' LIMIT 1",
        )
        .get(chemin, chemin) !== undefined
    );
  }

  /** Supprime un fichier ou un dossier entier (préfixe). */
  supprimer(chemin: string): void {
    this.db.prepare("DELETE FROM fichiers WHERE chemin = ? OR substr(chemin, 1, length(?) + 1) = ? || '/'").run(chemin, chemin, chemin);
  }

  existe(chemin: string): boolean {
    return this.nature(chemin) !== null;
  }

  /** Contenu direct d'un dossier (`''` = racine), trié par nom. */
  lister(dossier: string): Entree[] {
    const prefixe = dossier ? `${dossier}/` : '';
    const lignes = this.db.prepare('SELECT chemin, modifie FROM fichiers WHERE substr(chemin, 1, length(?)) = ?').all(prefixe, prefixe) as {
      chemin: string;
      modifie: number;
    }[];
    const entrees = new Map<string, Entree>();
    for (const { chemin, modifie } of lignes) {
      const reste = chemin.slice(prefixe.length);
      const [nom, ...suite] = reste.split('/');
      if (!nom) continue;
      if (suite.length > 0) entrees.set(nom, { name: nom, kind: 'dir' });
      else if (!entrees.has(nom)) entrees.set(nom, { name: nom, kind: 'file', lastModified: modifie });
    }
    return [...entrees.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
}
