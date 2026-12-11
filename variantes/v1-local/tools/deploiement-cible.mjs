// Cible de déploiement V1 : copie du fichier de l'application dans le dossier partagé (DEPLOIEMENT_DOSSIER).
// L'ancienne version est gardée dans <dossier>/_versions-application/ (les 10 plus récentes).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const VERSIONS = '_versions-application';
const CONSERVEES = 10;

function fichierApplication(projet) {
  return JSON.parse(readFileSync(join(projet, 'package.json'), 'utf8')).appFile ?? 'Application.html';
}

/** Copie atomique : écrit à côté puis renomme (les postes ouverts ne voient jamais un fichier à moitié copié). */
function copierAtomique(source, cible) {
  const provisoire = `${cible}.copie-en-cours`;
  copyFileSync(source, provisoire);
  if (statSync(provisoire).size !== statSync(source).size) throw new Error(`Copie incomplète de ${source}.`);
  renameSync(provisoire, cible);
}

function versions(dossier, appFile) {
  const d = join(dossier, VERSIONS);
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => f.startsWith(appFile.replace(/\.html?$/i, '')) && f.endsWith('.html'))
    .sort();
}

export const cible = {
  nom: 'V1 · dossier partagé',
  verifierConfig: (env) => (env.DEPLOIEMENT_DOSSIER ? [] : ['DEPLOIEMENT_DOSSIER']),
  destination: (env) => env.DEPLOIEMENT_DOSSIER,
  etapes: ({ env, horodatage, projet = '.' }) => {
    const dossier = env.DEPLOIEMENT_DOSSIER;
    const appFile = fichierApplication(projet);
    const base = appFile.replace(/\.html?$/i, '');
    return [
      {
        libelle: `Vérifier le dossier partagé (${dossier})`,
        faire: () => {
          if (!existsSync(dossier) || !statSync(dossier).isDirectory())
            throw new Error(`Dossier introuvable : ${dossier}. Vérifiez le chemin et l’accès réseau.`);
          if (!existsSync(join(projet, 'dist', appFile))) throw new Error(`dist/${appFile} absent : la construction a échoué.`);
        },
      },
      {
        libelle: `Garder la version en place dans ${VERSIONS}/`,
        faire: () => {
          if (!existsSync(join(dossier, appFile))) return;
          mkdirSync(join(dossier, VERSIONS), { recursive: true });
          copyFileSync(join(dossier, appFile), join(dossier, VERSIONS, `${base}-${horodatage}.html`));
          const liste = versions(dossier, appFile);
          for (const ancienne of liste.slice(0, Math.max(0, liste.length - CONSERVEES))) rmSync(join(dossier, VERSIONS, ancienne));
        },
      },
      {
        libelle: `Copier dist/${appFile} dans le dossier partagé`,
        faire: () => copierAtomique(join(projet, 'dist', appFile), join(dossier, appFile)),
      },
    ];
  },
  retour: ({ env, horodatage, projet = '.' }) => {
    const dossier = env.DEPLOIEMENT_DOSSIER;
    const appFile = fichierApplication(projet);
    const base = appFile.replace(/\.html?$/i, '');
    return [
      {
        libelle: `Remettre la version précédente (${VERSIONS}/) et garder l’actuelle de côté`,
        faire: () => {
          const precedente = versions(dossier, appFile)
            .filter((f) => !f.includes('-avant-retour') && !f.includes('-remise'))
            .at(-1);
          if (!precedente) throw new Error(`Aucune version précédente dans ${join(dossier, VERSIONS)}.`);
          if (existsSync(join(dossier, appFile)))
            copyFileSync(join(dossier, appFile), join(dossier, VERSIONS, `${base}-${horodatage}-avant-retour.html`));
          copierAtomique(join(dossier, VERSIONS, precedente), join(dossier, appFile));
          renameSync(join(dossier, VERSIONS, precedente), join(dossier, VERSIONS, `${precedente.replace(/\.html$/, '')}-remise.html`));
        },
      },
    ];
  },
};
