// Verrou des garde-fous : empreintes des fichiers qui définissent les contrôles (scripts, configurations, seuils,
// listes blanches, outils, tests de lot, règles de l'agent). L'agent ne peut pas les affaiblir sans que cela se voie.
//
//   node tools/garde-fous.mjs              vérifie (chaque tâche, hook de commit)
//   node tools/garde-fous.mjs --strict     vérifie sans tolérance (intégration continue)
//   node tools/garde-fous.mjs --valider    enregistre l'état actuel comme référence — À LANCER PAR UN HUMAIN
//                                          (cette commande demande toujours confirmation dans les listes blanches)
//
// Modification légitime pendant la construction : l'agent l'inscrit dans plan/GARDE-FOUS.md (« - `chemin` : raison »).
// La vérification locale passe alors avec un avertissement, mais l'intégration continue reste rouge tant qu'un humain
// n'a pas relu et validé (npm run garde-fous:valider), ce qui garde l'agent autonome sans lui laisser le dernier mot.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Ce qui est protégé : fichiers, dossiers (suffixe /) et champs de package.json (package.json#champ). */
export const PROTEGES = [
  'package.json#scripts',
  // Socle précodé et variantes, avant leur application (le dossier disparaît ensuite).
  'variantes/',
  'package.json#overrides',
  'package.json#dependencies',
  'package.json#devDependencies',
  'package.json#budget',
  'package.json#sobriete',
  'src/core/themes/sobriete.ts',
  // Modules optionnels (choix du cadrage) : la copie installée dans src/modules/ doit leur rester identique.
  'modules-optionnels/',
  'package.json#csp',
  'package.json#controles',
  'package.json#profil',
  'package.json#construction',
  'stryker.config.mjs',
  '.vscode/settings.json',
  '.claude/settings.json',
  '.gitignore',
  '.gitattributes',
  'tsconfig.json',
  'vite.config.ts',
  'playwright.config.ts',
  'eslint.config.js',
  '.prettierrc.json',
  '.prettierignore',
  '.secretlintrc.json',
  '.secretlintignore',
  '.dependency-cruiser.cjs',
  '.github/workflows/',
  '.github/CODEOWNERS',
  '.github/skills/SKILLS.lock.json',
  '.github/copilot-instructions.md',
  'AGENTS.md',
  'tools/',
  'scripts/',
  'tests/e2e/lot/',
  'tests/e2e/perf/',
  // Règles et protocole de l'agent : il ne peut pas affaiblir ses propres consignes.
  '.github/prompts/',
  '.github/instructions/',
  '.github/skills/interface-socle/',
  '.github/skills/regles-metier/',
  '.github/skills/import-excel/',
  '.github/skills/relecture-securite/',
  '.github/skills/conformite/',
  '.github/skills/diagnostic/',
  '.github/skills/tests-et-preuves/',
  '.github/skills/evolution-donnees/',
  '.github/dependabot.yml',
  '.claude/commands/',
  // Agents et modèles : l'agent ne choisit pas son propre modèle.
  '.github/agents/',
  '.claude/agents/',
  // Catalogue des modèles et règles par agent (minimum de chaque rôle) : modifiable à la main, validé par un humain.
  'config/modeles.json',
  // Référentiel RGAA : retirer un critère fausserait le taux et la déclaration d'accessibilité.
  'config/rgaa-4.1.2.json',
  'PROMPT-DEMARRAGE.txt',
  'PROMPTS.md',
  'docs/socle/',
  '.devcontainer/',
];
export const FICHIER_VERROU = 'garde-fous.lock.json';
export const FICHIER_DEMANDES = 'plan/GARDE-FOUS.md';

const empreinte = (texte) => createHash('sha256').update(texte.replace(/\r\n/g, '\n'), 'utf8').digest('hex');

function listerDossier(racine, dossier) {
  const complet = join(racine, dossier);
  if (!existsSync(complet)) return [];
  const sortie = [];
  for (const nom of readdirSync(complet)) {
    const chemin = join(complet, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...listerDossier(racine, relative(racine, chemin).split(sep).join('/')));
    else sortie.push(relative(racine, chemin).split(sep).join('/'));
  }
  return sortie;
}

/** Empreintes actuelles de tout ce qui est protégé. */
export function calculerEmpreintes(racine) {
  const resultat = {};
  const pkg = existsSync(join(racine, 'package.json')) ? JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8')) : {};
  for (const entree of PROTEGES) {
    if (entree.startsWith('package.json#')) {
      const champ = entree.slice('package.json#'.length);
      resultat[entree] = empreinte(JSON.stringify(pkg[champ] ?? null));
    } else if (entree.endsWith('/')) {
      for (const f of listerDossier(racine, entree.slice(0, -1))) resultat[f] = empreinte(readFileSync(join(racine, f), 'utf8'));
    } else if (existsSync(join(racine, entree))) {
      resultat[entree] = empreinte(readFileSync(join(racine, entree), 'utf8'));
    }
  }
  return Object.fromEntries(Object.entries(resultat).sort(([a], [b]) => a.localeCompare(b)));
}

/** Chemins déclarés par l'agent dans plan/GARDE-FOUS.md (section « Demandes en attente »). */
export function demandesEnAttente(racine) {
  const chemin = join(racine, FICHIER_DEMANDES);
  if (!existsSync(chemin)) return new Map();
  const texte = readFileSync(chemin, 'utf8');
  const section = texte.split(/^## /m).find((s) => s.startsWith('Demandes en attente')) ?? '';
  return new Map([...section.matchAll(/^-\s*`([^`]+)`\s*:\s*(.+)$/gm)].map((m) => [m[1].trim(), m[2].trim()]));
}

export function verifier(racine, { strict = false } = {}) {
  const cheminVerrou = join(racine, FICHIER_VERROU);
  if (!existsSync(cheminVerrou))
    return { erreurs: [`${FICHIER_VERROU} absent : lancer « npm run garde-fous:valider » (humain).`], avertissements: [], ecarts: [] };
  const reference = JSON.parse(readFileSync(cheminVerrou, 'utf8')).empreintes ?? {};
  const actuel = calculerEmpreintes(racine);
  const ecarts = [];
  for (const [f, h] of Object.entries(actuel)) {
    if (!(f in reference)) ecarts.push({ fichier: f, nature: 'ajouté' });
    else if (reference[f] !== h) ecarts.push({ fichier: f, nature: 'modifié' });
  }
  for (const f of Object.keys(reference)) if (!(f in actuel)) ecarts.push({ fichier: f, nature: 'supprimé' });

  const demandes = demandesEnAttente(racine);
  const erreurs = [];
  const avertissements = [];
  for (const e of ecarts) {
    const raison = demandes.get(e.fichier);
    if (raison && !strict) avertissements.push(`${e.fichier} (${e.nature}) — demande en attente de validation : ${raison}`);
    else if (raison) erreurs.push(`${e.fichier} (${e.nature}) — demande non encore validée par un humain : ${raison}`);
    else erreurs.push(`${e.fichier} (${e.nature}) — modification d'un garde-fou non déclarée dans ${FICHIER_DEMANDES}`);
  }
  erreurs.push(
    ...reglagesLocauxDangereux(racine),
    ...codeDeContournement(racine),
    ...modelesDesAgents(racine),
    ...modulesOptionnelsModifies(racine),
  );
  return { erreurs, avertissements, ecarts };
}

const DOSSIERS_IGNORES = new Set(['node_modules', '.git', 'dist', 'coverage', 'reports', 'test-results', 'playwright-report', 'variantes']);
const MOTS_DE_CONTOURNEMENT =
  /GARDE_FOUS_(VALIDE|HORS_TERMINAL)|--valider|garde-fous\.lock|GITHUB_ACTIONS|scripts\/deployer|tools\/deploiement|hooksPath|--no-verify|controle-complet/i;

/**
 * Code du projet (hors fichiers protégés) qui cite un mécanisme de contournement : un test écrit par l'agent pourrait,
 * lancé par « npx vitest », valider lui-même les garde-fous ou simuler GitHub Actions pour déployer.
 */
export function codeDeContournement(racine) {
  const erreurs = [];
  const parcourir = (dossier) => {
    const complet = join(racine, dossier);
    if (!existsSync(complet)) return;
    for (const nom of readdirSync(complet)) {
      if (DOSSIERS_IGNORES.has(nom)) continue;
      const relatif = dossier ? `${dossier}/${nom}` : nom;
      if (relatif === '.claude/worktrees') continue; // copies du projet des Constructeurs parallèles (v17)
      if (PROTEGES.some((p) => !p.includes('#') && (p.endsWith('/') ? relatif.startsWith(p) || `${relatif}/` === p : p === relatif)))
        continue;
      if (statSync(join(racine, relatif)).isDirectory()) parcourir(relatif);
      else if (/\.(m|c)?[jt]sx?$/.test(nom) && MOTS_DE_CONTOURNEMENT.test(readFileSync(join(racine, relatif), 'utf8')))
        erreurs.push(`${relatif} cite un mécanisme de contournement des garde-fous ou du déploiement : à retirer.`);
    }
  };
  parcourir('');
  return erreurs;
}

/**
 * Modèles permis dans les agents et commandes : Opus et Sonnet, plus les modèles du catalogue config/modeles.json
 * (fichier protégé : un modèle ajouté, Fable ou non-Claude compris, l'est avec la validation d'un humain).
 */
const MODELE_PERMIS = /^(opus|sonnet|claude-(opus|sonnet)-[\w.-]+|Claude (Opus|Sonnet) \d+(\.\d+)?( \(copilot\))?)$/;
const MODELES_INTERDITS = /\b(fable|mythos)\b/i;
const AGENTS_INTEGRES = new Set(['ask', 'agent', 'plan', 'edit']);

const fichiersSous = (racine, dossier, filtre) => {
  const complet = join(racine, dossier);
  if (!existsSync(complet)) return [];
  return readdirSync(complet).flatMap((nom) => {
    const relatif = `${dossier}/${nom}`;
    if (statSync(join(racine, relatif)).isDirectory()) return fichiersSous(racine, relatif, filtre);
    return filtre.test(nom) ? [relatif] : [];
  });
};
const entete = (texte) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(texte)?.[1] ?? '';
const champ = (texte, nom) => new RegExp(`^${nom}:[ \\t]*(.*)$`, 'm').exec(entete(texte))?.[1]?.trim();
const sansGuillemets = (v) => v.trim().replace(/^['"]|['"]$/g, '');
const listeModeles = (valeur) =>
  valeur
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map(sansGuillemets)
    .filter(Boolean);

/**
 * Bascule automatique du modèle : chaque agent et chaque commande Claude Code fixe un modèle Opus ou Sonnet (ou un modèle
 * du catalogue config/modeles.json), chaque prompt désigne un agent existant (nom exact, sensible à la casse). Aucun
 * modèle Fable ou Mythos hors du catalogue, nulle part (skills et réglages compris).
 */
export function modelesDesAgents(racine) {
  const erreurs = [];
  const lire = (chemin) => readFileSync(join(racine, chemin), 'utf8');
  const catalogue = new Set();
  if (existsSync(join(racine, 'config', 'modeles.json')))
    try {
      for (const m of Object.values(JSON.parse(lire('config/modeles.json')).modeles ?? {}))
        for (const nom of [m.copilot, m.claude]) if (typeof nom === 'string' && nom) catalogue.add(nom);
    } catch {
      erreurs.push('config/modeles.json : JSON illisible (npm run modeles le vérifie).');
    }
  const verifierModele = (chemin, obligatoire) => {
    const valeur = champ(lire(chemin), 'model');
    if (valeur === undefined) {
      if (obligatoire) erreurs.push(`${chemin} : pas de modèle (champ « model »).`);
      return;
    }
    const modeles = listeModeles(valeur);
    if (modeles.length === 0) erreurs.push(`${chemin} : modèle vide (champ « model »).`);
    for (const m of modeles)
      if (!MODELE_PERMIS.test(m) && !catalogue.has(m))
        erreurs.push(
          `${chemin} : modèle « ${m} » non permis (Opus, Sonnet ou un modèle du catalogue config/modeles.json${MODELES_INTERDITS.test(m) ? ' ; Fable et Mythos : accord explicite de l’utilisateur requis' : ''}).`,
        );
  };
  const agents = fichiersSous(racine, '.github/agents', /\.agent\.md$/);
  const noms = new Set(agents.map((a) => sansGuillemets(champ(lire(a), 'name') ?? '')));
  for (const a of agents) verifierModele(a, true);
  for (const f of [...fichiersSous(racine, '.claude/agents', /\.md$/), ...fichiersSous(racine, '.claude/commands', /\.md$/)])
    verifierModele(f, true);
  for (const f of fichiersSous(racine, '.github/skills', /^SKILL\.md$/)) verifierModele(f, false);
  for (const f of fichiersSous(racine, '.github/prompts', /\.prompt\.md$/)) {
    verifierModele(f, false);
    const agent = champ(lire(f), 'agent');
    if (!agent) erreurs.push(`${f} : prompt sans agent (champ « agent ») : le modèle ne bascule pas.`);
    else if (!AGENTS_INTEGRES.has(sansGuillemets(agent)) && !noms.has(sansGuillemets(agent)))
      erreurs.push(`${f} : agent « ${sansGuillemets(agent)} » introuvable dans .github/agents/ (nom exact, majuscules comprises).`);
  }
  for (const reglages of ['.claude/settings.json', '.vscode/settings.json'])
    if (existsSync(join(racine, reglages)) && /"model[^"]*"\s*:\s*"[^"]*\b(fable|mythos)\b/i.test(lire(reglages)))
      erreurs.push(`${reglages} : modèle Fable ou Mythos : accord explicite de l’utilisateur requis.`);
  return erreurs;
}

/** Réglages locaux de Claude Code (non versionnés) qui désactiveraient les garde-fous. */
/**
 * Un module optionnel installé (src/modules/<nom>, copié depuis modules-optionnels/<nom>) reste identique à sa source
 * protégée : l'écran Qualité ne doit pas pouvoir être retouché pour masquer un résultat. Seul le rapport intégré
 * (data/rapport.genere.json, ignoré par git) diffère.
 */
export function modulesOptionnelsModifies(racine) {
  const source = join(racine, 'modules-optionnels');
  if (!existsSync(source)) return [];
  const erreurs = [];
  for (const nom of readdirSync(source, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)) {
    const installe = join(racine, 'src', 'modules', nom);
    if (!existsSync(installe)) continue;
    const lister = (dossier) => {
      const fichiers = [];
      const parcourir = (d, rel) => {
        for (const f of readdirSync(d, { withFileTypes: true })) {
          const r = rel ? `${rel}/${f.name}` : f.name;
          if (f.isDirectory()) parcourir(join(d, f.name), r);
          else if (r !== 'data/rapport.genere.json') fichiers.push(r);
        }
      };
      parcourir(dossier, '');
      return fichiers.sort();
    };
    const attendus = lister(join(source, nom));
    const presents = lister(installe);
    const differents = [...new Set([...attendus, ...presents])].filter((r) => {
      const a = join(source, nom, r);
      const b = join(installe, r);
      return (
        !existsSync(a) ||
        !existsSync(b) ||
        readFileSync(a, 'utf8').replace(/\r\n/g, '\n') !== readFileSync(b, 'utf8').replace(/\r\n/g, '\n')
      );
    });
    if (differents.length)
      erreurs.push(
        `src/modules/${nom} diffère du module optionnel protégé (${differents.slice(0, 3).join(', ')}) : le réinstaller avec « npm run module-optionnel -- ${nom} --maj ».`,
      );
  }
  return erreurs;
}

export function reglagesLocauxDangereux(racine) {
  const chemin = join(racine, '.claude', 'settings.local.json');
  if (!existsSync(chemin)) return [];
  let reglages;
  try {
    reglages = JSON.parse(readFileSync(chemin, 'utf8'));
  } catch {
    return ['.claude/settings.local.json illisible : le corriger ou le supprimer.'];
  }
  const erreurs = [];
  if (reglages?.disableAllHooks) erreurs.push('.claude/settings.local.json désactive les hooks (disableAllHooks) : retirer ce réglage.');
  if (reglages?.hooks && Object.keys(reglages.hooks).length > 0)
    erreurs.push('.claude/settings.local.json redéfinit des hooks : les déclarer dans .claude/settings.json (protégé) à la place.');
  const permissions = reglages?.permissions ?? {};
  if (permissions.defaultMode === 'bypassPermissions')
    erreurs.push('.claude/settings.local.json active « bypassPermissions » : retirer ce réglage.');
  return erreurs;
}

export function valider(racine, motif = 'validation manuelle') {
  const avant = verifier(racine, { strict: true }).ecarts;
  writeFileSync(
    join(racine, FICHIER_VERROU),
    `${JSON.stringify({ version: 1, valideLe: new Date().toISOString(), motif, empreintes: calculerEmpreintes(racine) }, null, 2)}\n`,
  );
  const cheminDemandes = join(racine, FICHIER_DEMANDES);
  if (existsSync(cheminDemandes) && avant.length > 0) {
    const texte = readFileSync(cheminDemandes, 'utf8');
    const date = new Date().toISOString().slice(0, 10);
    const historique = `\n- ${date} · ${motif} : ${avant.map((e) => `\`${e.fichier}\` (${e.nature})`).join(', ')}\n`;
    const vide = texte.replace(/(## Demandes en attente[^\n]*\n)([\s\S]*?)(?=\n## |$)/, '$1\n_(aucune)_\n');
    writeFileSync(
      cheminDemandes,
      vide.trimEnd() + (vide.includes('## Historique des validations') ? '' : '\n\n## Historique des validations\n') + historique,
    );
  }
  return avant;
}

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--valider')) {
    // Validation humaine. Un agent lance ses commandes sans terminal interactif (Claude Code) ou dans le terminal de
    // VS Code (Copilot), où il ne tape rien : un code aléatoire est à recopier. Ce n'est pas une barrière absolue
    // (un agent qui exécute du code peut tout faire) : la confiance repose aussi sur l'intégration continue
    // (garde-fous --strict à chaque push) et sur CODEOWNERS pour garde-fous.lock.json.
    // Hors terminal, GARDE_FOUS_HORS_TERMINAL=1 n'est accepté que pour la maintenance du kit lui-même (dossier variantes/).
    const maintenanceKit = existsSync(join(racine, 'variantes')) && process.env.GARDE_FOUS_HORS_TERMINAL === '1';
    if (!maintenanceKit) {
      if (!process.stdin.isTTY) {
        console.error(
          '[garde-fous] Validation refusée : à lancer vous-même dans PowerShell, dans le terminal de VS Code ou, depuis claude.ai, dans un Codespace GitHub du dépôt (« npm run garde-fous:valider "motif" » puis git push), pas par l’agent.',
        );
        process.exit(1);
      }
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const { createInterface } = await import('node:readline/promises');
      const lecteur = createInterface({ input: process.stdin, output: process.stdout });
      const reponse = await lecteur.question(`[garde-fous] Validation humaine : recopiez le code ${code} puis Entrée : `);
      lecteur.close();
      if (reponse.trim() !== code) {
        console.error('[garde-fous] Code incorrect : validation abandonnée.');
        process.exit(1);
      }
    }
    const ecarts = valider(racine, args[args.indexOf('--valider') + 1] ?? 'validation manuelle');
    console.log(
      ecarts.length === 0
        ? '[garde-fous] Aucun écart : référence réenregistrée.'
        : `[garde-fous] ${ecarts.length} modification(s) validée(s) :`,
    );
    for (const e of ecarts) console.log(`  - ${e.fichier} (${e.nature})`);
    // Commit de la validation : le hook refuse tout commit du verrou sans GARDE_FOUS_VALIDE=1.
    if (existsSync(join(racine, '.git'))) {
      try {
        execFileSync(
          'git',
          ['add', FICHIER_VERROU, FICHIER_DEMANDES, ...ecarts.filter((e) => e.nature !== 'supprimé').map((e) => e.fichier.split('#')[0])],
          { cwd: racine, stdio: 'inherit' },
        );
        execFileSync('git', ['commit', '-m', `Garde-fous validés : ${args[args.indexOf('--valider') + 1] ?? 'validation manuelle'}`], {
          cwd: racine,
          stdio: 'inherit',
          env: { ...process.env, GARDE_FOUS_VALIDE: '1' },
        });
      } catch {
        console.warn('[garde-fous] Référence enregistrée, mais le commit automatique a échoué : committez garde-fous.lock.json vous-même.');
      }
    }
  } else {
    const strict = args.includes('--strict') || process.env.CI === 'true';
    const { erreurs, avertissements } = verifier(racine, { strict });
    for (const a of avertissements) console.warn(`[garde-fous] ATTENTION ${a}`);
    for (const e of erreurs) console.error(`[garde-fous] ERREUR ${e}`);
    if (erreurs.length > 0) {
      console.error(
        `[garde-fous] ${erreurs.length} écart(s). Un garde-fou ne se modifie qu'avec une demande dans ${FICHIER_DEMANDES}, validée par un humain (npm run garde-fous:valider).`,
      );
      process.exit(1);
    }
    console.log(
      `[garde-fous] OK${avertissements.length ? ` (${avertissements.length} demande(s) en attente de validation humaine)` : ''}.`,
    );
  }
}
