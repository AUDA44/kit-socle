// Renomme dist/index.html selon le champ "appFile" de package.json et vérifie qu'il est autonome.
import { existsSync, readFileSync, renameSync, statSync } from 'node:fs';

const { appFile = 'Application.html' } = JSON.parse(readFileSync('package.json', 'utf8'));
const src = 'dist/index.html';
const dst = `dist/${appFile}`;
if (!existsSync(src)) {
  console.error(`[rename-output] ${src} introuvable : le build a-t-il échoué ?`);
  process.exit(1);
}
renameSync(src, dst);

const html = readFileSync(dst, 'utf8');
// Aucune ressource externe ou locale ne doit être chargée (file:// interdit fetch).
const forbidden = [/<script[^>]+src=/i, /<link[^>]+rel=["']stylesheet["'][^>]+href=/i, /<link[^>]+rel=["']modulepreload/i];
const hit = forbidden.find((re) => re.test(html));
if (hit) {
  console.error(`[rename-output] ${dst} référence une ressource externe (${hit}). Tout doit être inliné.`);
  process.exit(1);
}
const mo = (statSync(dst).size / 1024 / 1024).toFixed(2);
console.log(`[rename-output] OK : ${dst} (${mo} Mo), fichier autonome.`);
