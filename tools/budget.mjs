// Budget de taille du fichier livré : compare dist/<appFile> au champ "budget.fichierMo" de package.json.
// Usage : `npm run budget` après `npm run build`. Code 1 si le budget est dépassé ou si dist est absent.
import { existsSync, readFileSync, statSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const appFile = pkg.appFile ?? 'Application.html';
const budgetMo = pkg.budget?.fichierMo;
if (typeof budgetMo !== 'number' || !(budgetMo > 0)) {
  console.error('[budget] package.json : champ "budget": { "fichierMo": <nombre> } manquant ou invalide.');
  process.exit(1);
}
const fichier = `dist/${appFile}`;
if (!existsSync(fichier)) {
  console.error(`[budget] ${fichier} introuvable : lancer npm run build.`);
  process.exit(1);
}
const mo = statSync(fichier).size / 1024 / 1024;
const resume = `${fichier} : ${mo.toFixed(2)} Mo pour un budget de ${budgetMo} Mo (${Math.round((mo / budgetMo) * 100)} %)`;
if (mo > budgetMo) {
  console.error(`[budget] DÉPASSÉ : ${resume}. Alléger (polices, bibliothèques, images) ou justifier dans docs/DECISIONS.md.`);
  process.exit(1);
}
console.log(`[budget] OK : ${resume}.`);
