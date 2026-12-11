// Contrôle de traçabilité : règles métier ↔ tests ↔ tâches ↔ avancement ↔ modules de la spécification.
// Sans dépendance, rapide. Usage : `npm run tracabilite`. Code 1 si une erreur bloquante est trouvée.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const RE_REGLE = /R-[A-Z0-9]+-\d{2,}/g;

function lire(chemin) {
  return readFileSync(chemin, 'utf8');
}

/** Liste récursive des fichiers d'un dossier dont le nom satisfait le filtre (dossier absent = liste vide). */
function lister(dossier, filtre) {
  if (!existsSync(dossier)) return [];
  const resultat = [];
  for (const nom of readdirSync(dossier)) {
    if (nom === 'node_modules') continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) resultat.push(...lister(chemin, filtre));
    else if (filtre(nom)) resultat.push(chemin);
  }
  return resultat;
}

/** Supprime les commentaires JS/TS en respectant les chaînes (un « // » dans une chaîne n'est pas un commentaire). */
function sansCommentaires(code) {
  let sortie = '';
  for (let i = 0; i < code.length;) {
    const c = code[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === '\\' ? 2 : 1;
      sortie += code.slice(i, j + 1);
      i = j + 1;
    } else if (c === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
    } else if (c === '/' && code[i + 1] === '*') {
      const fin = code.indexOf('*/', i + 2);
      i = fin < 0 ? code.length : fin + 2;
    } else {
      sortie += c;
      i++;
    }
  }
  return sortie;
}

/** Position après la parenthèse fermante qui correspond à celle ouverte à `debut` (chaînes ignorées). */
function fermer(code, debut) {
  let profondeur = 0;
  for (let i = debut; i < code.length; i++) {
    const c = code[i];
    if (c === '"' || c === "'" || c === '`') {
      i++;
      while (i < code.length && code[i] !== c) i += code[i] === '\\' ? 2 : 1;
    } else if (c === '(') profondeur++;
    else if (c === ')' && --profondeur === 0) return i + 1;
  }
  return -1;
}

/** Titres (premier argument chaîne) des appels it( / test( / describe( ; les variantes skip / todo sont ignorées. */
export function titresDeTests(source) {
  const code = sansCommentaires(source);
  const titres = [];
  const re = /(?<![\w$.])(?:it|test|describe)((?:\.\w+)*)\s*(\(|`)/g;
  for (const m of code.matchAll(re)) {
    const modifs = m[1].split('.').filter(Boolean);
    if (modifs.some((x) => /^(skip|todo|skipIf)$/.test(x))) continue;
    let pos = m.index + m[0].length - 1; // sur « ( » ou « ` »
    if (modifs.includes('each')) {
      if (code[pos] === '`') {
        pos = code.indexOf('`', pos + 1);
        if (pos < 0) continue;
        pos += 1;
      } else {
        pos = fermer(code, pos);
        if (pos < 0) continue;
      }
      while (/\s/.test(code[pos] ?? '')) pos++;
      if (code[pos] !== '(') continue;
    } else if (code[pos] === '`') continue;
    let i = pos + 1;
    while (/\s/.test(code[i] ?? '')) i++;
    const guillemet = code[i];
    if (guillemet !== '"' && guillemet !== "'" && guillemet !== '`') continue;
    let j = i + 1;
    while (j < code.length && code[j] !== guillemet) j += code[j] === '\\' ? 2 : 1;
    titres.push(code.slice(i + 1, j));
  }
  return titres;
}

/** Lots de plan/PROGRESS.md : { numero, taches: [{ id, cochee }] } dans l'ordre du fichier. */
export function lotsDeProgress(texte) {
  const lots = [];
  let courant = null;
  for (const ligne of texte.split(/\r?\n/)) {
    // « Lot 2 · … », « Lot final · … », « Lot finition visuelle · … » : identifiant en minuscules avec tirets
    // (étiquette git lot-<identifiant>-debut, rapport plan/relectures/lot-<identifiant>.md).
    const titre = ligne.match(/^##\s+Lot\s+(.+?)\s+·/i);
    if (titre) {
      const numero = titre[1]
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      courant = { numero, taches: [] };
      lots.push(courant);
      continue;
    }
    if (/^##\s/.test(ligne)) {
      courant = null;
      continue;
    }
    const tache = ligne.match(/^\s*-\s*\[([ xX])\]\s*\*\*([A-Z]\d+[\w-]*)\*\*/);
    if (courant && tache) courant.taches.push({ id: tache[2], cochee: tache[1] !== ' ' });
  }
  return lots;
}

const echapper = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Identifiants de règles présents dans les titres (lignes commençant par #) de BUSINESS_RULES.md. */
function reglesDesTitres(texte) {
  const ids = new Set();
  for (const ligne of texte.split(/\r?\n/)) {
    if (!/^#{1,6}\s/.test(ligne)) continue;
    for (const id of ligne.match(RE_REGLE) ?? []) ids.add(id);
  }
  return [...ids];
}

/** Première colonne des lignes du tableau de la section « ## 4. Modules » de SPEC.md. */
function modulesDeLaSpec(texte) {
  const lignes = texte.split(/\r?\n/);
  const debut = lignes.findIndex((l) => /^##\s+4\.\s+Modules\b/i.test(l));
  if (debut < 0) return null;
  const modules = [];
  for (let i = debut + 1; i < lignes.length; i++) {
    const l = lignes[i].trim();
    if (/^##\s/.test(l)) break;
    if (!l.startsWith('|')) continue;
    const cellules = l
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cellules.length === 0 || /^[-: ]+$/.test(cellules[0])) continue;
    const nom = cellules[0].replace(/[`*]/g, '').trim();
    if (nom === '' || nom.includes('<') || /^module$/i.test(nom)) continue;
    modules.push(nom);
  }
  return modules;
}

/**
 * Vérifie la traçabilité d'un projet situé dans `racine`.
 * @returns {{applicable: boolean, erreurs: string[], avertissements: string[], resume: Array<[string, string]>}}
 */
export function verifierTracabilite(racine) {
  const erreurs = [];
  const avertissements = [];
  const resume = [];
  const regles = join(racine, 'docs', 'BUSINESS_RULES.md');

  // 0. Cohérence de la documentation du kit (même avant le cadrage)
  erreurs.push(...verifierDocumentation(racine));

  if (!existsSync(regles)) {
    return { applicable: false, erreurs, avertissements, resume };
  }
  const cheminPkg = join(racine, 'package.json');
  const profil = existsSync(cheminPkg) ? (JSON.parse(lire(cheminPkg)).profil ?? 'standard') : 'standard';

  const fichiersTaches = lister(join(racine, 'plan', 'tasks'), (n) => /^F.*\.md$/.test(n));
  const fichiersSocle = lister(join(racine, 'plan', 'socle'), (n) => /^S.*\.md$/.test(n));
  const cheminProgress = join(racine, 'plan', 'PROGRESS.md');
  const progress = existsSync(cheminProgress) ? lire(cheminProgress) : null;
  if (progress === null) erreurs.push('plan/PROGRESS.md est introuvable.');

  const idsCoches = new Set();
  for (const m of (progress ?? '').matchAll(/^\s*-\s*\[x\]\s*\*\*([A-Z]\d+)\*\*/gim)) idsCoches.add(m[1].toUpperCase());

  // 1. Règles métier → tests (exigés seulement si la tâche qui cite la règle est cochée)
  const titresTests = lister(join(racine, 'src'), (n) => /\.test\.tsx?$/.test(n)).flatMap((f) => titresDeTests(lire(f)));
  const reglesTestees = new Set(titresTests.flatMap((t) => t.match(RE_REGLE) ?? []));
  const taches = fichiersTaches.map((f) => ({
    id: (f
      .split(sep)
      .pop()
      .match(/^([A-Z]\d+)/) ?? [])[1]?.toUpperCase(),
    texte: lire(f),
  }));
  const ids = reglesDesTitres(lire(regles));
  let couvertes = 0;
  let exigees = 0;
  for (const id of ids) {
    const citantes = taches.filter((t) => t.texte.includes(id));
    const testee = reglesTestees.has(id);
    const cochee = citantes.some((t) => t.id && idsCoches.has(t.id));
    if (testee) {
      couvertes++;
      if (cochee) exigees++;
    } else if (cochee) {
      exigees++;
      erreurs.push(
        `Règle ${id} : aucun titre de test (it / test / describe, hors skip) de src/**/*.test.ts(x) ne la cite alors que sa tâche est cochée.`,
      );
    } else if (citantes.length === 0) {
      avertissements.push(`Règle ${id} : aucune tâche de plan/tasks/F*.md ne la cite.`);
    } else {
      avertissements.push(`Règle ${id} : pas encore de test (tâche ${citantes.map((t) => t.id ?? '?').join(', ')} non cochée).`);
    }
  }
  resume.push(['Règles métier', `${ids.length} (testées : ${couvertes}, exigées : ${exigees})`]);

  // 1 bis. Exécutant de chaque tâche fonctionnelle (Constructeur sur Sonnet, Expert sur Opus pour les tâches à risque)
  for (const f of fichiersTaches) {
    // Tolère les écritures courantes : « **Exécutant** : Expert », « **Exécutant :** Expert », sans gras, sans accent.
    const texte = readFileSync(f, 'utf8').normalize('NFC');
    const executant = /\*{0,2}Ex[ée]cutant\*{0,2}\s*:\s*\*{0,2}\s*([\p{L}-]+)/iu.exec(texte)?.[1];
    const nom = relative(racine, f).split(sep).join('/');
    if (!executant) erreurs.push(`${nom} : champ « **Exécutant** : Constructeur | Expert » absent (voir docs/templates/TASK.template.md).`);
    else if (!/^(constructeur|expert)$/i.test(executant))
      erreurs.push(`${nom} : exécutant « ${executant} » inconnu (Constructeur ou Expert).`);
  }

  // 2. Fichiers de tâches ↔ PROGRESS.md
  if (progress !== null) {
    const lignes = progress.split(/\r?\n/).filter((l) => /^\s*-\s*\[[ xX]\]/.test(l));
    const aUneLigne = (fichier) => {
      const id = fichier
        .split(sep)
        .pop()
        .match(/^([A-Z]\d+)/)?.[1];
      return id ? lignes.some((l) => l.includes(`**${id}**`)) : false;
    };
    for (const f of [...fichiersTaches, ...fichiersSocle]) {
      if (!aUneLigne(f)) erreurs.push(`${relative(racine, f).split(sep).join('/')} n'a aucune ligne dans plan/PROGRESS.md.`);
    }
    let pointeurs = 0;
    for (const l of lignes) {
      if (l.includes('<')) continue; // ligne de gabarit
      const chemin = l.match(/`(plan\/[^`]+\.md)`/)?.[1];
      if (!chemin) continue;
      pointeurs++;
      if (!existsSync(join(racine, chemin))) erreurs.push(`PROGRESS.md pointe vers ${chemin}, fichier inexistant.`);
    }
    resume.push(['Tâches / socle', `${fichiersTaches.length} F*, ${fichiersSocle.length} S*, ${pointeurs} renvois vérifiés`]);
  }

  // 3. Modules de la spécification ↔ tâches
  const cheminSpec = join(racine, 'docs', 'SPEC.md');
  if (!existsSync(cheminSpec)) {
    avertissements.push('docs/SPEC.md est absent : modules non vérifiés.');
  } else {
    const modules = modulesDeLaSpec(lire(cheminSpec));
    if (modules === null) {
      avertissements.push('docs/SPEC.md : section « ## 4. Modules » introuvable.');
    } else {
      const tout = taches.map((t) => t.texte.toLowerCase()).join('\n');
      for (const m of modules) {
        if (!tout.includes(m.toLowerCase())) erreurs.push(`Module « ${m} » (SPEC §4) : cité dans aucun plan/tasks/F*.md.`);
      }
      resume.push(['Modules (SPEC §4)', String(modules.length)]);
    }
  }

  // 4. Cadrage complet : aucun champ de gabarit « <…> » oublié dans les documents produits au cadrage
  const restants = champsNonRemplis(racine);
  for (const r of restants) erreurs.push(`${r.fichier}:${r.ligne} : champ de gabarit non rempli « ${r.texte} ».`);
  resume.push(['Champs de gabarit restants', String(restants.length)]);

  // 5. Relecture et journal imposés
  if (progress !== null) {
    const lots = lotsDeProgress(progress);
    lots.forEach((lot, i) => {
      const termine = lot.taches.length > 0 && lot.taches.every((t) => t.cochee);
      const suivantEntame = lots.slice(i + 1).some((l) => l.taches.some((t) => t.cochee));
      if (!termine || !suivantEntame) return;
      if (profil === 'essentiel') return; // profil Essentiel : une seule relecture, en finition (docs/socle/PROFILS.md)
      const rapport = join(racine, 'plan', 'relectures', `lot-${lot.numero}.md`);
      const accepte = existsSync(rapport) && /^[\s*_]*Verdict\s*:\s*lot accepté\s*\.?[\s*_]*$/im.test(lire(rapport)); // ligne seule : le gabarit « accepté / à corriger » ne compte pas;
      if (!accepte) {
        erreurs.push(
          `Lot ${lot.numero} terminé mais relecture absente ou non acceptée : le lot suivant ne peut pas avancer (plan/relectures/lot-${lot.numero}.md, ligne « Verdict : lot accepté »).`,
        );
      }
    });
    const cheminJournal = join(racine, 'plan', 'JOURNAL.md');
    const journal = existsSync(cheminJournal) ? lire(cheminJournal) : '';
    // Relecture finale exigée dès que Z01 est cochée, quel que soit le profil
    const z01 = lots.flatMap((l) => l.taches).find((t) => t.id?.toUpperCase() === 'Z01');
    if (z01?.cochee) {
      const final = join(racine, 'plan', 'relectures', 'lot-final.md');
      if (!existsSync(final) || !/^[\s*_]*Verdict\s*:\s*lot accepté\s*\.?[\s*_]*$/im.test(lire(final)))
        erreurs.push(
          'Z01 cochée mais relecture finale absente ou non acceptée (plan/relectures/lot-final.md, ligne « Verdict : lot accepté »).',
        );
    }
    const aJournaliser = lots.flatMap((l) => l.taches).filter((t) => t.cochee && /^[SF]\d+/i.test(t.id));
    for (const t of aJournaliser) {
      const mot = new RegExp(`(?<![A-Za-z0-9-])${echapper(t.id)}(?![A-Za-z0-9]|-corr)`, 'i');
      if (!mot.test(journal)) erreurs.push(`Tâche ${t.id} cochée mais jamais citée dans plan/JOURNAL.md.`);
    }
    resume.push(['Lots / journal', `${lots.length} lots, ${aJournaliser.length} tâches cochées à journaliser`]);

    // 6. Skills déclarés par tâche fonctionnelle cochée (ligne « Skills : … » du journal) et skills attendus
    const connus = new Set(lister(join(racine, '.github', 'skills'), (n) => n === 'SKILL.md').map((f) => f.split(sep).at(-2)));
    let declarees = 0;
    for (const t of taches) {
      if (!t.id || !idsCoches.has(t.id)) continue;
      const mot = new RegExp(`(?<![A-Za-z0-9-])${echapper(t.id)}(?![A-Za-z0-9])`, 'i');
      const lignes = journal.split(/\r?\n/).filter((l) => mot.test(l) && /Skills?\s*:/i.test(l));
      if (lignes.length === 0) {
        erreurs.push(`Tâche ${t.id} cochée sans ligne « Skills : … » dans plan/JOURNAL.md (skills ouverts pour la tâche, ou « aucun »).`);
        continue;
      }
      declarees++;
      const cites = lignes.join(' ').toLowerCase();
      for (const nom of cites.match(/[a-z]+(?:-[a-z]+)+/g) ?? [])
        if (/^(interface|regles|import|relecture|ui|motion)-/.test(nom) && connus.size > 0 && !connus.has(nom))
          avertissements.push(`Tâche ${t.id} : skill « ${nom} » inconnu (dossiers de .github/skills/).`);
      for (const [skill, raison] of skillsAttendus(t.texte))
        if (!cites.includes(skill))
          erreurs.push(`Tâche ${t.id} : skill « ${skill} » attendu (${raison}) mais absent de sa ligne « Skills : » du journal.`);
    }
    resume.push(['Skills déclarés', `${declarees} tâche(s) fonctionnelle(s) cochée(s) avec leur ligne « Skills : »`]);
  }

  return { applicable: true, erreurs, avertissements, resume };
}

/**
 * Skills qu'une tâche impose, d'après son fichier rempli (les gabarits « <…> » ne comptent pas) :
 * règle R-… citée → regles-metier ; livrable `ui/` → interface-socle ; section EXCEL.md citée → import-excel ;
 * tâche Expert pour des droits ou la sécurité → relecture-securite.
 */
export function skillsAttendus(texte) {
  const attendus = [];
  if (/\bR-[A-Z0-9]+-\d+/.test(texte)) attendus.push(['regles-metier', 'règle métier citée']);
  if (/`ui\/`\s*:\s*[^<\s]/.test(texte)) attendus.push(['interface-socle', 'écran livré']);
  if (/EXCEL\.md\s*§\s*[^<\s]/.test(texte)) attendus.push(['import-excel', 'import ou export Excel']);
  const executant = /\*{0,2}Ex[ée]cutant\*{0,2}\s*:\s*\*{0,2}\s*([\p{L}-]+)(.*)$/imu.exec(texte.normalize('NFC'));
  if (executant && /^expert$/i.test(executant[1]) && /droits?|s[ée]curit[ée]|r[ôo]les?|authentification/i.test(executant[2] ?? ''))
    attendus.push(['relecture-securite', 'tâche Expert sur les droits ou la sécurité']);
  return attendus;
}

const DOCUMENTS_CADRAGE = ['docs/SPEC.md', 'docs/DATA_MODEL.md', 'docs/BUSINESS_RULES.md', 'docs/DECISIONS.md', 'docs/EXCEL.md'];

/**
 * Champs « <…> » restés tels quels dans les documents de cadrage. Le code (blocs ``` et `…`) et les commentaires
 * HTML sont ignorés : les types TypeScript (Array<string>) n'y sont donc pas pris pour des champs.
 */
export function champsNonRemplis(racine) {
  const trouves = [];
  for (const rel of DOCUMENTS_CADRAGE) {
    const chemin = join(racine, ...rel.split('/'));
    if (!existsSync(chemin)) continue;
    let dansCode = false;
    lire(chemin)
      .split(/\r?\n/)
      .forEach((brute, i) => {
        if (/^\s*(```|~~~)/.test(brute)) {
          dansCode = !dansCode;
          return;
        }
        if (dansCode) return;
        const ligne = brute.replace(/`[^`]*`/g, '').replace(/<!--.*?-->/g, '');
        for (const m of ligne.matchAll(/<([^<>\n]{1,80})>/g)) {
          const contenu = m[1].trim();
          if (/^\/?(br|b|i|em|strong|sup|sub|kbd|details|summary|span|div|a)(\s[^>]*)?\/?$/i.test(contenu)) continue; // balise HTML
          trouves.push({ fichier: rel, ligne: i + 1, texte: `<${contenu}>` });
        }
      });
  }
  return trouves;
}

function afficher(res) {
  if (!res.applicable) {
    console.log('Cadrage non réalisé : traçabilité non applicable');
    for (const e of res.erreurs) console.error(`ERREUR ${e}`);
    return;
  }
  console.log('Traçabilité');
  const largeur = Math.max(...res.resume.map(([k]) => k.length), 10);
  for (const [k, v] of res.resume) console.log(`  ${k.padEnd(largeur)} | ${v}`);
  console.log(`  ${'Avertissements'.padEnd(largeur)} | ${res.avertissements.length}`);
  console.log(`  ${'Erreurs'.padEnd(largeur)} | ${res.erreurs.length}`);
  for (const a of res.avertissements) console.warn(`  [avertissement] ${a}`);
  for (const e of res.erreurs) console.error(`  [erreur] ${e}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = verifierTracabilite(process.cwd());
  afficher(res);
  process.exit(res.erreurs.length > 0 ? 1 : 0);
}

/**
 * Cohérence de la documentation : chaque tâche du socle (plan/socle/S*.md) doit figurer dans le gabarit du plan
 * et dans le guide (citée telle quelle ou couverte par une plage « Sxx–Syy »).
 */
export function verifierDocumentation(racine) {
  const erreurs = [];
  const gabarit = join(racine, 'docs', 'templates', 'PROGRESS.template.md');
  const guide = join(racine, 'docs', 'GUIDE.md');
  if (!existsSync(gabarit) || !existsSync(guide)) return erreurs;
  const texteGabarit = lire(gabarit);
  const texteGuide = lire(guide);
  const plages = [...texteGuide.matchAll(/S(\d{2})\s*[–-]\s*S(\d{2})/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const ids = lister(join(racine, 'plan', 'socle'), (n) => /^S\d{2}.*\.md$/.test(n)).map((f) => f.split(sep).pop().slice(0, 3));
  for (const id of new Set(ids)) {
    const n = Number(id.slice(1));
    if (!texteGabarit.includes(`**${id}**`)) erreurs.push(`Documentation : ${id} absente de docs/templates/PROGRESS.template.md.`);
    const dansGuide = new RegExp(`\\b${id}\\b`).test(texteGuide) || plages.some(([a, b]) => n >= a && n <= b);
    if (!dansGuide) erreurs.push(`Documentation : ${id} n'est pas décrite dans docs/GUIDE.md.`);
  }
  return erreurs;
}
