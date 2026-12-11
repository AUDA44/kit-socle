// Cible de déploiement V2 : le serveur interne. Le paquet (application construite + serveur) est déposé dans
// <racine>/arrivee/<version>/ sur la machine, puis le script du serveur (deploiement/serveur.sh ou serveur.ps1)
// remplace l'application, installe les dépendances, redémarre le service et garde les 5 versions précédentes.
// Deux modes :
//   DEPLOIEMENT_MODE=ssh      (serveur Linux) : DEPLOIEMENT_SSH=compte@machine, DEPLOIEMENT_RACINE=/opt/application
//   DEPLOIEMENT_MODE=dossier  (Windows ou partage réseau) : DEPLOIEMENT_RACINE=\\machine\application et
//                             DEPLOIEMENT_COMMANDE = commande qui lance le script sur la machine ({action}, {racine},
//                             {version}, {scripts} = dossier des scripts relatif à la racine, selon l'action)
// Vérification finale facultative : DEPLOIEMENT_URL (ex. http://machine:3000) → GET /api/sante.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { verifierCode } from './deploiement.mjs';

const CONTENU = ['dist', 'server', 'src', 'deploiement', 'package.json', 'package-lock.json', 'tsconfig.json'];

/**
 * Remplace {action}, {racine}, {version} et {scripts} dans la commande configurée. {scripts} : dossier des scripts du
 * serveur, relatif à la racine (la nouvelle version pour une mise à jour, la version en service pour un retour).
 */
export function commandeServeur(modele, valeurs) {
  const v = { ...valeurs, scripts: valeurs.action === 'retour' ? 'application/deploiement' : `arrivee/${valeurs.version}/deploiement` };
  return modele.replace(/\{(action|racine|version|scripts)\}/g, (_, cle) => v[cle] ?? '');
}

/** Racine côté serveur (Linux) protégée pour le shell distant. */
function q(texte) {
  return `'${String(texte).replace(/'/g, `'\\''`)}'`;
}

async function verifierSante(url, { attente = 3000, essais = 10, requete = fetch } = {}) {
  for (let i = 0; i < essais; i++) {
    try {
      const rep = await requete(`${url.replace(/\/$/, '')}/api/sante`);
      if (rep.ok) return;
    } catch {
      /* serveur en cours de redémarrage */
    }
    await new Promise((r) => setTimeout(r, attente));
  }
  throw new Error(`${url}/api/sante ne répond pas : vérifiez le service (journal du serveur) ; retour possible avec --retour.`);
}

export const cible = {
  nom: 'V2 · serveur interne',
  verifierConfig: (env) => {
    const manquantes = [];
    const mode = env.DEPLOIEMENT_MODE;
    if (mode !== 'ssh' && mode !== 'dossier') manquantes.push('DEPLOIEMENT_MODE (ssh ou dossier)');
    if (!env.DEPLOIEMENT_RACINE) manquantes.push('DEPLOIEMENT_RACINE');
    if (mode === 'ssh' && !env.DEPLOIEMENT_SSH) manquantes.push('DEPLOIEMENT_SSH');
    if (mode === 'dossier' && !env.DEPLOIEMENT_COMMANDE) manquantes.push('DEPLOIEMENT_COMMANDE');
    return manquantes;
  },
  destination: (env) => (env.DEPLOIEMENT_MODE === 'ssh' ? `${env.DEPLOIEMENT_SSH}:${env.DEPLOIEMENT_RACINE}` : env.DEPLOIEMENT_RACINE),
  etapes: ({ env, horodatage, version, outils, projet = '.' }) => {
    const nom = `${horodatage}-${version}`;
    const paquet = join('livraison', `serveur-${nom}.tar.gz`);
    const paquetAbsolu = join(projet, paquet);
    const racine = env.DEPLOIEMENT_RACINE;
    // Sans shell par défaut (cmd.exe couperait une commande ssh distante sur « && » et l'exécuterait en local) ;
    // seule l'étape locale DEPLOIEMENT_COMMANDE demande explicitement un shell.
    const lancer = (cmd, args, message, options) => verifierCode(outils.executer(cmd, args, { shell: false, ...options }), message);
    const etapes = [
      {
        libelle: `Préparer le paquet ${paquet}`,
        faire: () => {
          mkdirSync(join(projet, 'livraison'), { recursive: true });
          const presents = CONTENU.filter((f) => existsSync(join(projet, f)));
          lancer('tar', ['-czf', paquet, ...presents], 'Création du paquet impossible (commande tar).', { cwd: projet });
        },
      },
    ];
    if (env.DEPLOIEMENT_MODE === 'ssh') {
      const ssh = env.DEPLOIEMENT_SSH;
      const arrivee = `${racine}/arrivee/${nom}`;
      etapes.push(
        {
          libelle: `Envoyer le paquet sur ${ssh}`,
          faire: () => {
            lancer('ssh', ['-o', 'BatchMode=yes', ssh, `mkdir -p ${q(arrivee)}`], `Connexion SSH à ${ssh} impossible.`);
            lancer('scp', ['-o', 'BatchMode=yes', paquetAbsolu, `${ssh}:${arrivee}.tar.gz`], 'Envoi du paquet impossible (scp).');
          },
        },
        {
          libelle: 'Installer la nouvelle version et redémarrer le service (deploiement/serveur.sh)',
          faire: () =>
            lancer(
              'ssh',
              [
                '-o',
                'BatchMode=yes',
                ssh,
                `tar -xzf ${q(`${arrivee}.tar.gz`)} -C ${q(arrivee)} && rm -f ${q(`${arrivee}.tar.gz`)} && sh ${q(`${arrivee}/deploiement/serveur.sh`)} mettre-a-jour ${q(racine)} ${q(nom)}`,
              ],
              'La mise à jour a échoué sur le serveur (la version précédente a été remise si l’installation avait commencé).',
            ),
        },
      );
    } else {
      etapes.push(
        {
          libelle: `Déposer le paquet dans ${join(racine, 'arrivee', nom)}`,
          faire: () => {
            if (!existsSync(racine)) throw new Error(`Dossier introuvable : ${racine}.`);
            mkdirSync(join(racine, 'arrivee', nom), { recursive: true });
            lancer('tar', ['-xzf', paquetAbsolu, '-C', join(racine, 'arrivee', nom)], 'Dépôt du paquet impossible.');
          },
        },
        {
          libelle: 'Installer la nouvelle version et redémarrer le service (DEPLOIEMENT_COMMANDE)',
          faire: () =>
            lancer(
              commandeServeur(env.DEPLOIEMENT_COMMANDE, { action: 'mettre-a-jour', racine, version: nom }),
              [],
              'La mise à jour a échoué sur le serveur.',
              { shell: true },
            ),
        },
      );
    }
    if (env.DEPLOIEMENT_URL)
      etapes.push({ libelle: `Vérifier ${env.DEPLOIEMENT_URL}/api/sante`, faire: () => verifierSante(env.DEPLOIEMENT_URL) });
    return etapes;
  },
  retour: ({ env, outils }) => {
    const racine = env.DEPLOIEMENT_RACINE;
    const etapes = [
      env.DEPLOIEMENT_MODE === 'ssh'
        ? {
            libelle: 'Remettre la version précédente et redémarrer (deploiement/serveur.sh retour)',
            faire: () =>
              verifierCode(
                outils.executer('ssh', [
                  '-o',
                  'BatchMode=yes',
                  env.DEPLOIEMENT_SSH,
                  `sh ${q(`${racine}/application/deploiement/serveur.sh`)} retour ${q(racine)}`,
                ]),
                'Le retour a échoué sur le serveur.',
              ),
          }
        : {
            libelle: 'Remettre la version précédente et redémarrer (DEPLOIEMENT_COMMANDE)',
            faire: () =>
              verifierCode(
                outils.executer(commandeServeur(env.DEPLOIEMENT_COMMANDE, { action: 'retour', racine, version: '' }), [], { shell: true }),
                'Le retour a échoué sur le serveur.',
              ),
          },
    ];
    if (env.DEPLOIEMENT_URL)
      etapes.push({ libelle: `Vérifier ${env.DEPLOIEMENT_URL}/api/sante`, faire: () => verifierSante(env.DEPLOIEMENT_URL) });
    return etapes;
  },
};

export { verifierSante };
