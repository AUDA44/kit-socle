// Copie le fichier unique construit dans livraison/ avec un mode d'emploi court.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { appFile = 'Application.html', description = '' } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('livraison', { recursive: true });
copyFileSync(`dist/${appFile}`, `livraison/${appFile}`);
writeFileSync(
  'livraison/LISEZ-MOI.txt',
  [
    description,
    '',
    `1. Déposez ${appFile} dans le dossier partagé de l'équipe.`,
    '2. Ouvrez-le par double-clic avec Edge ou Chrome.',
    "3. Au premier lancement, choisissez le dossier de données (le même pour toute l'équipe).",
    '',
    'Guide complet : README_UTILISATEUR.md',
  ].join('\r\n'),
);
console.log(`[livrer] livraison/${appFile} prêt.`);
