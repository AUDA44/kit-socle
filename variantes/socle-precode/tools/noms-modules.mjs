// Noms de module interdits : collections et fichiers du socle, et collections déjà déclarées par un module.
// Un module « projet » ou « users » serait confondu avec projet.json ou le fichier des comptes.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const NOMS_RESERVES = ['projet', 'projets', 'users', 'utilisateurs', 'admin', 'core', 'journal', 'parametres', 'vues'];

/** Noms de collections déclarés (`definirCollection({ nom: '…' })`) dans les sources sous `dossier`. */
export function collectionsDeclarees(dossier) {
  const noms = [];
  const parcourir = (d) => {
    for (const nom of existsSync(d) ? readdirSync(d) : []) {
      const chemin = join(d, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.tsx?$/.test(nom) && !/\.test\.tsx?$/.test(nom)) {
        const texte = readFileSync(chemin, 'utf8');
        if (texte.includes('definirCollection(')) for (const m of texte.matchAll(/\bnom:\s*'([a-z][a-z0-9-]*)'/g)) noms.push(m[1]);
      }
    }
  };
  parcourir(dossier);
  return noms;
}

/** Nom déjà pris (au singulier ou au pluriel) : renvoie la liste des noms pris, sinon null. */
export function nomPris(id, dossierSource = 'src') {
  const pris = new Set([...NOMS_RESERVES, ...collectionsDeclarees(dossierSource)]);
  const variantes = [id, `${id}s`, id.endsWith('s') ? id.slice(0, -1) : id];
  return variantes.some((v) => pris.has(v)) ? [...pris].sort() : null;
}
