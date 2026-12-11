// Intégrité des skills tiers : compare le sha256 de chaque fichier au verrou .github/skills/SKILLS.lock.json.
// Usage : `npm run skills:verifier` (contrôle) ou `node tools/verifier-skills.mjs --generer` (réécrit le verrou,
// à faire seulement après avoir relu volontairement une mise à jour du skill). Code 1 si un fichier a changé, manque ou a été ajouté.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RACINE = '.github/skills';
const VERROU = `${RACINE}/SKILLS.lock.json`;
const SKILLS = {
  'ui-ux-pro-max': {
    source: 'github.com/nextlevelbuilder/ui-ux-pro-max-skill',
    commit: '95b29e8',
    licence: 'MIT',
    note: 'aperçu (preview.py) retiré, chemins adaptés au kit',
  },
  impeccable: { source: 'github.com/pbakaus/impeccable', commit: '3930843', licence: 'Apache-2.0', note: 'lanceur retiré' },
  'motion-design': { source: 'github.com/lottiefiles/motion-design-skill', commit: 'f9a8a04', licence: 'MIT' },
};

function fichiers(dossier) {
  const liste = [];
  for (const nom of readdirSync(dossier).sort()) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) liste.push(...fichiers(chemin));
    else liste.push(chemin);
  }
  return liste;
}

// Fichiers texte : fins de ligne normalisées (Git pour Windows peut les convertir en CRLF à l'extraction).
const sha256 = (chemin) => {
  const octets = readFileSync(chemin);
  const texte = !octets.includes(0) ? octets.toString('utf8') : null;
  return createHash('sha256')
    .update(texte !== null && texte.includes('\r\n') ? Buffer.from(texte.replace(/\r\n/g, '\n'), 'utf8') : octets)
    .digest('hex');
};

function empreintes(nom) {
  const base = `${RACINE}/${nom}`;
  if (!existsSync(base)) return {};
  const res = {};
  for (const f of fichiers(base))
    res[
      f
        .slice(base.length + 1)
        .split('\\')
        .join('/')
    ] = sha256(f);
  return res;
}

if (process.argv.includes('--generer')) {
  const verrou = { genere: 'node tools/verifier-skills.mjs --generer', skills: {} };
  for (const [nom, meta] of Object.entries(SKILLS)) {
    verrou.skills[nom] = { ...meta, fichiers: empreintes(nom) };
  }
  writeFileSync(VERROU, JSON.stringify(verrou, null, 2) + '\n');
  const total = Object.values(verrou.skills).reduce((n, s) => n + Object.keys(s.fichiers).length, 0);
  console.log(`[skills] Verrou écrit : ${VERROU} (${total} fichiers).`);
  process.exit(0);
}

if (!existsSync(VERROU)) {
  console.error(`[skills] ${VERROU} introuvable. Générer avec : node tools/verifier-skills.mjs --generer`);
  process.exit(1);
}
const verrou = JSON.parse(readFileSync(VERROU, 'utf8'));
const problemes = [];
let nb = 0;
for (const [nom, attendu] of Object.entries(verrou.skills)) {
  const reel = empreintes(nom);
  for (const [f, h] of Object.entries(attendu.fichiers)) {
    nb++;
    if (!(f in reel)) problemes.push(`manquant : ${nom}/${f}`);
    else if (reel[f] !== h) problemes.push(`modifié : ${nom}/${f}`);
  }
  for (const f of Object.keys(reel)) if (!(f in attendu.fichiers)) problemes.push(`ajouté : ${nom}/${f}`);
}
if (problemes.length > 0) {
  console.error(`[skills] Intégrité compromise (${problemes.length}) :`);
  for (const p of problemes) console.error(`  - ${p}`);
  console.error('Si la modification est voulue : relire le changement puis régénérer avec --generer.');
  process.exit(1);
}
console.log(`[skills] OK : ${nb} fichiers tiers conformes au verrou (${Object.keys(verrou.skills).length} skills).`);
