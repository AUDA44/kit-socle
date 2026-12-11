// Vagues de construction : quelles tâches d'un lot peuvent avancer en même temps (v17, construction parallèle).
// Lit plan/PROGRESS.md et, pour chaque tâche, son fichier (plan/tasks/Fxx-*.md) : « Dépend de », « Module »,
// « Socle touché ». Outil déterministe : aucune décision n'est laissée à un agent.
//
//   npm run plan:vagues                    tableau par lot (largeur, chemin critique, gain théorique)
//   npm run plan:vagues -- --prochaine     prochaine vague à lancer (JSON), pour l'orchestrateur
//   npm run plan:vagues -- --json          tout le calcul en JSON
//   npm run plan:vagues -- --plafond 2     plafond de Constructeurs simultanés (défaut : package.json, sinon 3)
//   npm run plan:vagues -- --duree 20      durée estimée d'une tâche en séquentiel, en minutes (défaut : 8)
//
// Verdict réaliste (essai v17 : 5 tâches de 6 min, 2 processeurs → aucun gain) : chaque vague coûte la tâche la plus
// lente, ralentie si les Constructeurs dépassent la moitié des processeurs, plus la fusion vérifiée (≈ 3,5 min) ; le
// parallèle n'est conseillé que s'il fait gagner au moins 15 min et 30 %. Consommation d'IA : environ 3 fois plus.
//
// Règles : une tâche n'entre dans une vague que si toutes ses dépendances sont faites (cochées ou dans une vague
// précédente) ; deux tâches du même module ne sont jamais dans la même vague ; une tâche qui touche le socle
// (« Socle touché » renseigné, ou tâche S/Z) est seule dans sa vague ; au plus « plafond » tâches par vague.
import { existsSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lotsDeProgress } from './tracabilite.mjs';

export const PLAFOND_PAR_DEFAUT = 3;
export const PLAFOND_MAXIMAL = 4;
export const DUREE_TACHE_PAR_DEFAUT = 8; // minutes, tâche d'application du kit construite en séquentiel
export const DUREE_FUSION = 3.5; // minutes : contrôle complet et E2E après chaque vague
export const GAIN_MINIMAL = { minutes: 15, part: 0.3 };
// Identifiant de tâche : « F03 », « F03-corr » ; « F03-F04 » se lit comme deux identifiants.
const ID = /\b([SFZ]\d+(?:-(?![SFZ]\d)[a-z0-9]+)*)\b/gi;

/** Forme canonique d'un identifiant de tâche : « F03-corr ». */
export const normaliserId = (id) => id.charAt(0).toUpperCase() + id.slice(1).toLowerCase();
const lire = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null);
const champ = (texte, nom) => new RegExp(`\\*\\*${nom}\\*\\*\\s*:\\s*([^·\\n]*)`, 'i').exec(texte)?.[1]?.trim() ?? '';
const gabarit = (v) => !v || /^<.*>$/.test(v);

/** Chemin du fichier de chaque tâche, d'après les lignes « - [ ] **Fxx** · … → `plan/tasks/…` » de PROGRESS.md. */
export function fichiersDesTaches(progress) {
  const out = new Map();
  for (const l of progress.split(/\r?\n/)) {
    const m = /^\s*-\s*\[[ xX]\]\s*\*\*([A-Z]\d+[\w-]*)\*\*.*?`(plan\/[^`]+\.md)`/.exec(l);
    if (m) out.set(m[1], m[2]);
  }
  return out;
}

/** Lecture d'une tâche : dépendances, modules touchés, socle touché. */
export function lireTache(id, texte) {
  const dep = champ(texte ?? '', 'Dépend de');
  const module = champ(texte ?? '', 'Module');
  const socle = champ(texte ?? '', 'Socle touché');
  const dependances = gabarit(dep) ? [] : [...new Set([...dep.matchAll(ID)].map((m) => normaliserId(m[1])))].filter((d) => d !== id);
  const chemins = [...module.matchAll(/src\/modules\/([\w-]+)/g)].map((m) => m[1]);
  const modules = chemins.length ? [...new Set(chemins)] : [gabarit(module) ? `?${id}` : module.toLowerCase().replace(/[`()]/g, '').trim()];
  const toucheSocle = /^[SZ]/i.test(id) || /src\/core/.test(module) || (!gabarit(socle) && !/^(aucun|non|néant|-)\.?$/i.test(socle));
  const fichiersSocle = gabarit(socle) ? [] : [...socle.matchAll(/[\w.-]+(?:\/[\w.*-]*)+|package(?:-lock)?\.json/g)].map((m) => m[0]);
  // Tâche à faire seule, en séquentiel : socle touché, ou « Exécutant : Expert » (tâche à risque).
  const expert = /\*\*Exécutant\*\*\s*:\s*Expert/i.test(texte ?? '');
  return { id, dependances, modules, toucheSocle, fichiersSocle, expert };
}

/**
 * Vagues d'un lot. `faites` : identifiants déjà réalisés (cochés), tous lots confondus.
 * Renvoie { vagues: [[id…]…], bloquees: [{ id, attend }] } ; une tâche dont une dépendance n'est ni faite ni dans le lot
 * est « bloquée » (elle attend un autre lot).
 */
export function vaguesDuLot(taches, faites, plafond = PLAFOND_PAR_DEFAUT) {
  const restantes = taches.filter((t) => !faites.has(t.id));
  const dansLeLot = new Set(restantes.map((t) => t.id));
  const fait = new Set(faites);
  // Bloquée : une dépendance n'est ni faite ni réalisable dans ce lot (directement ou par une tâche elle-même bloquée).
  const bloquees = [];
  for (let change = true; change;) {
    change = false;
    for (const t of restantes) {
      if (bloquees.some((b) => b.id === t.id)) continue;
      const attend = t.dependances.filter((d) => !fait.has(d) && (!dansLeLot.has(d) || bloquees.some((b) => b.id === d)));
      if (attend.length) {
        bloquees.push({ id: t.id, attend });
        change = true;
      }
    }
  }
  let aFaire = restantes.filter((t) => !bloquees.some((b) => b.id === t.id));
  const vagues = [];
  while (aFaire.length) {
    const pretes = aFaire.filter((t) => t.dependances.every((d) => fait.has(d)));
    if (!pretes.length) throw new Error(`Dépendances circulaires dans le lot : ${aFaire.map((t) => t.id).join(', ')}.`);
    const vague = [];
    const modules = new Set();
    for (const t of pretes) {
      if (vague.length >= plafond) break;
      if (t.toucheSocle || t.expert) {
        if (vague.length === 0) vague.push(t);
        break;
      }
      if (t.modules.some((m) => modules.has(m))) continue;
      vague.push(t);
      t.modules.forEach((m) => modules.add(m));
    }
    vagues.push(vague.map((t) => t.id));
    vague.forEach((t) => fait.add(t.id));
    aFaire = aFaire.filter((t) => !vague.includes(t));
  }
  return { vagues, bloquees };
}

/** Calcul complet depuis la racine d'une application. */
export function calculer(racine, plafond) {
  const progress = lire(join(racine, 'plan', 'PROGRESS.md'));
  if (progress === null) throw new Error('plan/PROGRESS.md introuvable.');
  const p = plafond ?? plafondDuProjet(racine);
  const fichiers = fichiersDesTaches(progress);
  const lots = lotsDeProgress(progress);
  // Les lots se font dans l'ordre : pour calculer les vagues d'un lot, les lots précédents sont supposés faits.
  const faites = new Set(lots.flatMap((l) => l.taches.filter((t) => t.cochee).map((t) => normaliserId(t.id))));
  const inconnues = new Set();
  const connus = new Set(lots.flatMap((l) => l.taches.map((t) => normaliserId(t.id))));
  const resultat = lots.map((lot) => {
    const taches = lot.taches.map((t) => {
      const chemin = fichiers.get(t.id);
      const lue = lireTache(normaliserId(t.id), chemin ? lire(join(racine, chemin)) : null);
      lue.dependances.filter((d) => !connus.has(d)).forEach((d) => inconnues.add(d));
      lue.dependances = lue.dependances.filter((d) => connus.has(d));
      return lue;
    });
    const { vagues, bloquees } = vaguesDuLot(taches, faites, p);
    vagues.flat().forEach((id) => faites.add(id)); // jamais les tâches bloquées
    const restantes = vagues.flat().length;
    return {
      lot: lot.numero,
      taches: taches.length,
      restantes,
      vagues,
      bloquees,
      largeur: vagues.length ? restantes / vagues.length : 0,
      gain: restantes ? 1 - vagues.length / restantes : 0,
    };
  });
  const fonctionnels = resultat.filter((r) => r.restantes && /^\d+$/.test(r.lot) && r.lot !== '0');
  const nT = fonctionnels.reduce((s, r) => s + r.restantes, 0);
  const nV = fonctionnels.reduce((s, r) => s + r.vagues.length, 0);
  return {
    plafond: p,
    lots: resultat,
    largeurMoyenne: nV ? nT / nV : 0,
    gainTheorique: nT ? 1 - nV / nT : 0,
    dependancesInconnues: [...inconnues],
  };
}

/** Plafond lu dans package.json (« construction » : { « parallele » : n }), borné entre 1 et PLAFOND_MAXIMAL. */
export function plafondDuProjet(racine) {
  try {
    const n = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8')).construction?.parallele;
    return Number.isInteger(n) ? Math.max(1, Math.min(PLAFOND_MAXIMAL, n)) : PLAFOND_PAR_DEFAUT;
  } catch {
    return PLAFOND_PAR_DEFAUT;
  }
}

/** Mode parallèle activé pour ce projet (choix du cadrage : package.json « construction.parallele » ≥ 2). */
export function modeParallele(racine) {
  try {
    const n = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8')).construction?.parallele;
    return Number.isInteger(n) && n >= 2;
  } catch {
    return false;
  }
}

/**
 * Prochaine vague : premier lot qui a des tâches restantes, première vague. Refusée (erreur) tant que le plan a une
 * dépendance inconnue ou qu'un lot non terminé contient une tâche bloquée : le plan est à corriger d'abord.
 */
export function prochaineVague(calcul) {
  if (calcul.dependancesInconnues.length)
    throw new Error(
      `dépendances inconnues dans le plan (${calcul.dependancesInconnues.join(', ')}) : corrigez les tâches avant de construire.`,
    );
  const lot = calcul.lots.find((l) => l.vagues.length || l.bloquees.length);
  if (!lot) return { lot: null, taches: [], plafond: calcul.plafond };
  if (lot.bloquees.length)
    throw new Error(
      `lot ${lot.lot} : ${lot.bloquees.map((b) => `${b.id} attend ${b.attend.join(', ')}`).join(' ; ')} : corrigez le plan avant de construire.`,
    );
  return { lot: lot.lot, taches: lot.vagues[0], plafond: calcul.plafond };
}

/**
 * Estimation réaliste des délais (minutes) : séquentiel = tâches × durée ; parallèle = pour chaque vague de n ≥ 2 tâches,
 * durée × ralentissement (n au-delà de la moitié des processeurs) + fusion ; une vague d'une tâche coûte sa durée.
 */
export function estimer(calcul, { duree = DUREE_TACHE_PAR_DEFAUT, processeurs = availableParallelism() } = {}) {
  const vagues = calcul.lots.filter((l) => /^\d+$/.test(l.lot) && l.lot !== '0').flatMap((l) => l.vagues);
  const places = Math.max(1, Math.floor(processeurs / 2));
  const sequentiel = vagues.reduce((s, v) => s + v.length * duree, 0);
  const parallele = vagues.reduce((s, v) => s + (v.length < 2 ? duree : duree * Math.max(1, v.length / places) + DUREE_FUSION), 0);
  const gagne = sequentiel - parallele;
  return {
    duree,
    processeurs,
    sequentiel,
    parallele,
    gagne,
    rentable: gagne >= GAIN_MINIMAL.minutes && sequentiel > 0 && gagne / sequentiel >= GAIN_MINIMAL.part,
  };
}

const pct = (x) => `${Math.round(x * 100)} %`;

function afficher(c, e) {
  const lignes = [`Vagues de construction (plafond : ${c.plafond} Constructeurs simultanés)`, ''];
  for (const l of c.lots) {
    if (!l.restantes && !l.bloquees.length) continue;
    lignes.push(
      `Lot ${l.lot} : ${l.restantes} tâche(s) restante(s) en ${l.vagues.length} vague(s), largeur ${l.largeur.toFixed(1)}, gain ${pct(l.gain)}`,
    );
    l.vagues.forEach((v, i) => lignes.push(`  vague ${i + 1} : ${v.join(', ')}`));
    l.bloquees.forEach((b) =>
      lignes.push(`  ${b.id} dépend de ${b.attend.join(', ')}, prévu(s) dans un lot suivant : à corriger dans le plan`),
    );
  }
  lignes.push(
    '',
    `Lots fonctionnels : largeur moyenne ${c.largeurMoyenne.toFixed(2)}, gain théorique ${pct(c.gainTheorique)} sur la construction des tâches.`,
    `Estimation (tâche de ${e.duree} min, ${e.processeurs} processeurs) : séquentiel ${Math.round(e.sequentiel)} min, parallèle ${Math.round(e.parallele)} min (fusions vérifiées comprises), consommation d'IA environ 3 fois plus forte en parallèle.`,
    e.rentable
      ? 'Le mode parallèle est utile pour cette application.'
      : `Construction séquentielle conseillée : le parallèle ferait gagner moins de ${GAIN_MINIMAL.minutes} min ou de ${pct(GAIN_MINIMAL.part)}.`,
  );
  if (c.dependancesInconnues.length) lignes.push(`Attention : dépendances inconnues ignorées : ${c.dependancesInconnues.join(', ')}.`);
  return lignes.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  try {
    const i = args.indexOf('--plafond');
    const plafond = i >= 0 ? Math.max(1, Math.min(PLAFOND_MAXIMAL, Number(args[i + 1]) || PLAFOND_PAR_DEFAUT)) : undefined;
    const c = calculer(process.cwd(), plafond);
    const j = args.indexOf('--duree');
    const e = estimer(c, j >= 0 && Number(args[j + 1]) > 0 ? { duree: Number(args[j + 1]) } : {});
    if (args.includes('--prochaine')) console.log(JSON.stringify(prochaineVague(c)));
    else if (args.includes('--json')) console.log(JSON.stringify({ ...c, estimation: e }, null, 2));
    else console.log(afficher(c, e));
  } catch (e) {
    console.error(`[vagues] ${e.message}`);
    process.exit(1);
  }
}
