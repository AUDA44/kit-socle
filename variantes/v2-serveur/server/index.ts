import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ouvrirBase } from './base';
import { construireApp } from './app';

const port = Number(process.env.PORT ?? 3000);
const dossier = process.env.DOSSIER_DONNEES ?? './donnees';
const conservees = Number(process.env.SAUVEGARDES_CONSERVEES ?? 14);
mkdirSync(join(dossier, 'sauvegardes'), { recursive: true });
const { appFile = 'Application.html' } = JSON.parse(readFileSync('package.json', 'utf8')) as { appFile?: string };

const db = ouvrirBase(join(dossier, 'application.db'));

/** Copie à chaud de la base (au démarrage puis chaque jour), les plus anciennes au-delà de SAUVEGARDES_CONSERVEES supprimées. */
async function sauvegarder(): Promise<void> {
  const nom = `application-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
  await db.backup(join(dossier, 'sauvegardes', nom));
  const copies = readdirSync(join(dossier, 'sauvegardes'))
    .filter((f) => f.startsWith('application-') && f.endsWith('.db'))
    .sort();
  for (const ancienne of copies.slice(0, Math.max(0, copies.length - conservees))) rmSync(join(dossier, 'sauvegardes', ancienne));
  console.log(`Sauvegarde de la base : ${nom}`);
}
await sauvegarder();
setInterval(() => void sauvegarder().catch((e: unknown) => console.error('Sauvegarde impossible :', e)), 24 * 60 * 60 * 1000).unref();

const app = await construireApp({ db, dossierStatique: 'dist', fichierApplication: appFile });
await app.listen({ port, host: process.env.HOTE ?? '0.0.0.0' });
console.log(`Serveur prêt sur http://localhost:${port}`);
