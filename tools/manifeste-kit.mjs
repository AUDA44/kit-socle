// Manifeste du kit d'une application (.kit/manifeste.json), écrit à l'application de la variante et tenu à jour par
// « npm run module-optionnel » et « npm run kit:mettre-a-jour » : version du kit installée, variante, modules
// optionnels, et le zip de cette version (.kit/kit-socle-application-<version>.zip). Le zip sert de référence lors de
// la mise à jour suivante : on y retrouve la version d'origine de chaque fichier du kit, pour savoir ce que
// l'application a retouché et fusionner proprement.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export const DOSSIER_KIT = '.kit';
export const FICHIER_MANIFESTE = join(DOSSIER_KIT, 'manifeste.json');
const MOTIF_ZIP = /^kit-socle-application-(v\d+(?:\.\d+)*)\.zip$/i;

/** Version écrite dans kit.json (racine du zip), sinon tirée du nom du zip, sinon null. */
export function versionDuKit(racine, nomZip = null) {
  const fichier = join(racine, 'kit.json');
  if (existsSync(fichier)) {
    try {
      const v = JSON.parse(readFileSync(fichier, 'utf8')).version;
      if (typeof v === 'string' && v) return v;
    } catch {
      // kit.json illisible : on se rabat sur le nom du zip.
    }
  }
  return (nomZip && MOTIF_ZIP.exec(basename(nomZip))?.[1]?.toLowerCase()) || null;
}

export function lireManifeste(racine) {
  const fichier = join(racine, FICHIER_MANIFESTE);
  return existsSync(fichier) ? JSON.parse(readFileSync(fichier, 'utf8')) : null;
}

export function ecrireManifeste(racine, manifeste) {
  mkdirSync(join(racine, DOSSIER_KIT), { recursive: true });
  writeFileSync(join(racine, FICHIER_MANIFESTE), `${JSON.stringify(manifeste, null, 2)}\n`);
}

/** Range le zip du kit dans .kit/ (copie, puis suppression de l'original s'il était à la racine du projet). */
export function rangerZip(racine, cheminZip) {
  mkdirSync(join(racine, DOSSIER_KIT), { recursive: true });
  const cible = join(DOSSIER_KIT, basename(cheminZip));
  if (join(racine, cible) !== join(racine, cheminZip)) {
    copyFileSync(join(racine, cheminZip), join(racine, cible));
    if (!cheminZip.includes('..')) rmSync(join(racine, cheminZip), { force: true });
  }
  return cible.split('\\').join('/');
}

/**
 * Manifeste initial, à l'application de la variante. Le zip du kit déposé à la racine (kit-socle-application-vX.zip)
 * est rangé dans .kit/ ; sans zip, la première mise à jour demandera l'ancien zip (--ancien).
 */
export function creerManifeste(racine, { variante }) {
  const zips = readdirSync(racine).filter((n) => MOTIF_ZIP.test(n));
  // v24.6 : l'installation (npm run demarrer) range déjà le zip dans .kit/.
  const dejaRanges = existsSync(join(racine, DOSSIER_KIT)) ? readdirSync(join(racine, DOSSIER_KIT)).filter((n) => MOTIF_ZIP.test(n)) : [];
  const zip =
    zips.length === 1 ? rangerZip(racine, zips[0]) : !zips.length && dejaRanges.length === 1 ? `${DOSSIER_KIT}/${dejaRanges[0]}` : null;
  const manifeste = {
    version: versionDuKit(racine, zips[0] ?? dejaRanges[0] ?? null),
    variante,
    modules: [],
    zip,
    installeLe: new Date().toISOString().slice(0, 10),
    misesAJour: [],
  };
  ecrireManifeste(racine, manifeste);
  return manifeste;
}

/** Ajoute un module optionnel au manifeste (sans effet si le manifeste n'existe pas). */
export function ajouterModule(racine, nom) {
  const manifeste = lireManifeste(racine);
  if (!manifeste) return null;
  if (!manifeste.modules.includes(nom)) manifeste.modules = [...manifeste.modules, nom].sort();
  ecrireManifeste(racine, manifeste);
  return manifeste;
}
