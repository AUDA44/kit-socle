import Database from 'better-sqlite3';

/**
 * Ouvre (ou crée) la base SQLite du serveur. Le socle précodé y range ses fichiers JSON (collections, journal,
 * copies, instantanés) tels qu'il les écrirait dans un dossier partagé, et les sessions ouvertes.
 */
export function ouvrirBase(chemin: string): Database.Database {
  const db = new Database(chemin);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS fichiers (chemin TEXT PRIMARY KEY, contenu BLOB NOT NULL, modifie INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (jeton TEXT PRIMARY KEY, login TEXT NOT NULL, expire INTEGER NOT NULL);
  `);
  return db;
}
