// Reprise d'un dossier partagé V1 dans le serveur V2 : npm run serveur:importer -- <dossier V1>
// Copie tous les fichiers du dossier (collections, journal, copies, instantanés) dans la base, sauf le fichier HTML de
// l'application. Arrêter le serveur avant ; une base déjà remplie est refusée (sauf --remplacer).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type Database from 'better-sqlite3';
import { ouvrirBase } from './base';
import { JOURNAL_COMPTES, nettoyerJournalComptes } from './droits';
import { Fichiers } from './fichiers';

/** Importe le dossier dans la base ; renvoie le nombre de fichiers copiés. */
export function importerDossier(db: Database.Database, dossier: string, options: { remplacer?: boolean } = {}): number {
  const dejaRemplie = db.prepare('SELECT COUNT(*) AS n FROM fichiers').get() as { n: number };
  if (dejaRemplie.n > 0 && !options.remplacer)
    throw new Error('La base contient déjà des données : relancez avec --remplacer pour les écraser.');
  const fichiers = new Fichiers(db);
  let n = 0;
  const parcourir = (d: string): void => {
    for (const nom of readdirSync(d)) {
      const chemin = join(d, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (!/\.html?$/i.test(nom)) {
        const cible = relative(dossier, chemin).split(sep).join('/');
        // Journal des comptes V1 : il contient les empreintes, lisibles en V2 par toute session ; elles sont retirées.
        const contenu = readFileSync(chemin);
        fichiers.ecrire(
          cible,
          JOURNAL_COMPTES.test(cible) ? Buffer.from(nettoyerJournalComptes(contenu.toString('utf8')), 'utf8') : contenu,
        );
        n++;
      }
    }
  };
  db.transaction(() => {
    if (options.remplacer) db.prepare('DELETE FROM fichiers').run();
    parcourir(dossier);
  })();
  return n;
}

if (process.argv[1]?.endsWith('importer.ts')) {
  const [source, drapeau] = process.argv.slice(2);
  if (!source) {
    console.error('Usage : npm run serveur:importer -- <dossier V1> [--remplacer]');
    process.exit(1);
  }
  const db = ouvrirBase(join(process.env.DOSSIER_DONNEES ?? './donnees', 'application.db'));
  console.log(`[importer] ${importerDossier(db, source, { remplacer: drapeau === '--remplacer' })} fichier(s) repris depuis ${source}.`);
}
