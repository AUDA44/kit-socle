// Modèles d'IA des agents (cadrage, question M ; ou à tout moment) :
//   npm run modeles                                    état : modèle de chaque agent, par outil
//   npm run modeles -- --proposer <agent>              choix proposés pour un agent (recommandé en premier)
//   npm run modeles -- --verifier <agent> <modèle>     avertissements pour un modèle (identifiant du catalogue)
//   npm run modeles -- --appliquer agent=modèle … [--confirmer]
//                                                      écrit le champ `model` des fichiers d'agents (Copilot et Claude)
//                                                      et la sélection dans config/modeles.json
//   npm run modeles -- --coherence                     vérifie que les fichiers d'agents suivent la sélection
// Le catalogue (modèles, niveaux, règles par agent) est dans config/modeles.json, modifiable à la main (fichier
// protégé). Un modèle sous le minimum de l'agent, non testé, au coût très élevé ou de niveau inconnu demande --confirmer.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FICHIER_CATALOGUE = 'config/modeles.json';
export const NIVEAUX = ['faible', 'moyen', 'eleve'];
export const COUTS = ['faible', 'moyen', 'eleve', 'tres-eleve'];

/** Fichiers où s'écrit le modèle de chaque agent. Claude Code : le Cadreur tourne dans la conversation de la commande. */
export const FICHIERS_AGENTS = {
  cadreur: { copilot: ['.github/agents/cadreur.agent.md'], claude: ['.claude/commands/cadrer-application.md'] },
  constructeur: {
    copilot: ['.github/agents/constructeur.agent.md'],
    claude: [
      '.claude/agents/constructeur.md',
      '.claude/agents/constructeur-parallele.md',
      '.claude/commands/construire-application.md',
      '.claude/commands/ajouter-fonctionnalite.md',
    ],
  },
  expert: { copilot: ['.github/agents/expert.agent.md'], claude: ['.claude/agents/expert.md'] },
  designer: { copilot: ['.github/agents/designer.agent.md'], claude: ['.claude/agents/designer.md'] },
  relecteur: { copilot: ['.github/agents/relecteur.agent.md'], claude: ['.claude/agents/relecteur.md', '.claude/commands/relire-lot.md'] },
};

const rang = (niveau) => NIVEAUX.indexOf(niveau);

/** Lit et vérifie le catalogue ; lève une erreur lisible s'il est mal formé. */
export function validerCatalogue(catalogue) {
  const erreurs = [];
  const { modeles, roles, selection } = catalogue ?? {};
  if (!modeles || typeof modeles !== 'object') erreurs.push('« modeles » manquant.');
  if (!roles || typeof roles !== 'object') erreurs.push('« roles » manquant.');
  if (!selection || typeof selection !== 'object') erreurs.push('« selection » manquant.');
  if (erreurs.length) throw new Error(`Catalogue invalide : ${erreurs.join(' ')}`);
  for (const [id, m] of Object.entries(modeles)) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) erreurs.push(`identifiant « ${id} » : minuscules, chiffres et tirets.`);
    if (!m.nom) erreurs.push(`${id} : « nom » manquant.`);
    if (!m.copilot && !m.claude) erreurs.push(`${id} : au moins un nom d'outil (« copilot » ou « claude »).`);
    if (m.niveau !== 'inconnu' && !NIVEAUX.includes(m.niveau)) erreurs.push(`${id} : niveau « ${m.niveau} » (${NIVEAUX.join(', ')}).`);
    if (m.cout && !COUTS.includes(m.cout)) erreurs.push(`${id} : coût « ${m.cout} » (${COUTS.join(', ')}).`);
    if (typeof m.teste !== 'boolean') erreurs.push(`${id} : « teste » vaut true ou false.`);
    if (m.secours && !modeles[m.secours]) erreurs.push(`${id} : modèle de secours « ${m.secours} » inconnu.`);
  }
  for (const agent of Object.keys(FICHIERS_AGENTS)) {
    const r = roles[agent];
    if (!r) {
      erreurs.push(`agent « ${agent} » absent de « roles ».`);
      continue;
    }
    if (!NIVEAUX.includes(r.minimum)) erreurs.push(`${agent} : minimum « ${r.minimum} ».`);
    if (!Array.isArray(r.proposes) || r.proposes.length === 0) erreurs.push(`${agent} : « proposes » vide.`);
    for (const id of r.proposes ?? []) if (!modeles[id]) erreurs.push(`${agent} : modèle proposé « ${id} » inconnu.`);
    if (!modeles[selection[agent]]) erreurs.push(`${agent} : modèle sélectionné « ${selection[agent]} » inconnu.`);
  }
  if (erreurs.length) throw new Error(`Catalogue invalide (${FICHIER_CATALOGUE}) :\n- ${erreurs.join('\n- ')}`);
  return catalogue;
}

export function lireCatalogue(chemin = FICHIER_CATALOGUE) {
  if (!existsSync(chemin)) throw new Error(`${chemin} introuvable.`);
  return validerCatalogue(JSON.parse(readFileSync(chemin, 'utf8')));
}

/** Avertissements pour un modèle sur un agent : chacun demande une confirmation explicite. */
export function avertissements(catalogue, agent, id) {
  const m = catalogue.modeles[id];
  const r = catalogue.roles[agent];
  if (!m) return [`Modèle « ${id} » absent du catalogue : ajoutez-le d'abord dans ${FICHIER_CATALOGUE}.`];
  const liste = [];
  if (m.niveau === 'inconnu') liste.push(`Niveau de « ${m.nom} » inconnu : à confirmer pour ${r.libelle}.`);
  else if (rang(m.niveau) < rang(r.minimum))
    liste.push(`« ${m.nom} » est sous le niveau minimum de ${r.libelle} (${r.minimum}) : résultats moins fiables.`);
  if (!m.teste) liste.push(`« ${m.nom} » n'a pas été testé avec le kit.`);
  if (m.cout === 'tres-eleve') liste.push(`« ${m.nom} » a un coût très élevé : il consomme nettement plus de crédits.`);
  return liste;
}

/** Choix proposés pour un agent : ceux du rôle (recommandé en premier), puis les modèles ajoutés au catalogue, adaptés et testés. */
export function proposer(catalogue, agent) {
  const r = catalogue.roles[agent];
  if (!r) throw new Error(`Agent inconnu : « ${agent} » (${Object.keys(FICHIERS_AGENTS).join(', ')}).`);
  const adapte = (id) => {
    const m = catalogue.modeles[id];
    return m && !m.saisieManuelle && m.teste && rang(m.niveau) >= rang(r.minimum);
  };
  // Les modèles de secours (ex. Opus 5 pour Opus 5.5) ne sont proposés que si le rôle les cite.
  const secours = new Set(
    Object.values(catalogue.modeles)
      .map((m) => m.secours)
      .filter(Boolean),
  );
  const ids = [...r.proposes.filter(adapte)];
  for (const id of Object.keys(catalogue.modeles)) if (!ids.includes(id) && !secours.has(id) && adapte(id)) ids.push(id);
  return ids.map((id, i) => ({ id, nom: catalogue.modeles[id].nom, recommande: i === 0 }));
}

/** Valeur du champ `model` pour un outil : Copilot = liste [modèle, secours] ; Claude = nom court ou complet. */
export function valeurModele(catalogue, id, outil) {
  const m = catalogue.modeles[id];
  if (outil === 'copilot') {
    if (!m.copilot) return null;
    const secours = m.secours ? catalogue.modeles[m.secours]?.copilot : null;
    return `[${[m.copilot, secours]
      .filter(Boolean)
      .map((n) => `'${n.replace(/'/g, "''")}'`)
      .join(', ')}]`;
  }
  return m.claude ?? null;
}

/** Remplace (ou ajoute) le champ `model` dans l'en-tête `---` d'un fichier Markdown, sans toucher au reste. */
export function remplacerModele(texte, valeur) {
  const fin = texte.startsWith('---\n') ? texte.indexOf('\n---', 4) : -1;
  if (fin < 0) throw new Error('en-tête « --- » introuvable');
  const entete = texte.slice(0, fin);
  const nouvel = /^model:.*$/m.test(entete) ? entete.replace(/^model:.*$/m, `model: ${valeur}`) : `${entete}\nmodel: ${valeur}`;
  return nouvel + texte.slice(fin);
}

export function modeleEcrit(texte) {
  const fin = texte.startsWith('---\n') ? texte.indexOf('\n---', 4) : -1;
  const ligne = fin < 0 ? null : texte.slice(0, fin).match(/^model:\s*(.*)$/m);
  return ligne ? ligne[1].trim() : null;
}

/**
 * Applique une sélection {agent: id}. Retourne les fichiers à écrire et les notes ; n'écrit rien (`ecrire` le fait).
 * Un outil où le modèle n'existe pas (ex. modèle seulement Copilot) garde le modèle recommandé du rôle.
 */
export function planifier(catalogue, choix, { confirmer = false, lire = (f) => readFileSync(f, 'utf8') } = {}) {
  const fichiers = new Map();
  const notes = [];
  const bloquants = [];
  const selection = { ...catalogue.selection };
  for (const [agent, id] of Object.entries(choix)) {
    if (!FICHIERS_AGENTS[agent]) throw new Error(`Agent inconnu : « ${agent} » (${Object.keys(FICHIERS_AGENTS).join(', ')}).`);
    if (!catalogue.modeles[id]) throw new Error(`Modèle « ${id} » absent de ${FICHIER_CATALOGUE} : ajoutez-le d'abord.`);
    const alertes = avertissements(catalogue, agent, id);
    if (alertes.length && !confirmer) bloquants.push(...alertes.map((a) => `${agent} : ${a}`));
    else notes.push(...alertes.map((a) => `${agent} : ${a} (confirmé)`));
    selection[agent] = id;
  }
  for (const [agent, id] of Object.entries(selection)) {
    for (const outil of ['copilot', 'claude']) {
      let valeur = valeurModele(catalogue, id, outil);
      if (!valeur) {
        const repli = catalogue.roles[agent].proposes[0];
        valeur = valeurModele(catalogue, repli, outil);
        notes.push(`${agent} : « ${catalogue.modeles[id].nom} » n'existe pas pour ${outil}, ${catalogue.modeles[repli].nom} y est gardé.`);
      }
      for (const f of FICHIERS_AGENTS[agent][outil]) {
        const avant = fichiers.get(f) ?? lire(f);
        fichiers.set(f, remplacerModele(avant, valeur));
      }
    }
  }
  return { selection, fichiers, notes, bloquants };
}

/** Écarts entre les fichiers d'agents et la sélection du catalogue (vide = cohérent). */
export function coherence(catalogue, lire = (f) => readFileSync(f, 'utf8')) {
  const { fichiers } = planifier(catalogue, {}, { confirmer: true, lire });
  const ecarts = [];
  for (const [f, attendu] of fichiers) if (modeleEcrit(lire(f)) !== modeleEcrit(attendu)) ecarts.push(f);
  return ecarts;
}

function etat(catalogue) {
  const lignes = [`Modèles des agents (${FICHIER_CATALOGUE}) :`];
  for (const agent of Object.keys(FICHIERS_AGENTS)) {
    const id = catalogue.selection[agent];
    const reco = catalogue.roles[agent].proposes[0];
    lignes.push(
      `- ${catalogue.roles[agent].libelle} : ${catalogue.modeles[id].nom}${id === reco ? ' (recommandé)' : ` (recommandé : ${catalogue.modeles[reco].nom})`}`,
    );
  }
  return lignes.join('\n');
}

export function principal(args, { chemin = FICHIER_CATALOGUE } = {}) {
  let catalogue;
  try {
    catalogue = lireCatalogue(chemin);
  } catch (e) {
    console.error(`[modeles] ${e.message}`);
    return 1;
  }
  const [action, ...reste] = args;
  try {
    if (!action) {
      console.log(etat(catalogue));
      return 0;
    }
    if (action === '--proposer') {
      const agent = reste[0];
      const liste = proposer(catalogue, agent);
      console.log(`Choix pour ${catalogue.roles[agent].libelle} :`);
      liste.forEach((c, i) => console.log(`${String.fromCharCode(65 + i)}. ${c.nom}${c.recommande ? ' (recommandé)' : ''} [${c.id}]`));
      console.log(`${String.fromCharCode(65 + liste.length)}. Autre : un modèle du catalogue, ou à y ajouter (${chemin}).`);
      return 0;
    }
    if (action === '--verifier') {
      const [agent, id] = reste;
      if (!catalogue.roles[agent]) throw new Error(`Agent inconnu : « ${agent} ».`);
      const liste = avertissements(catalogue, agent, id);
      console.log(
        liste.length
          ? liste.map((a) => `⚠ ${a}`).join('\n')
          : `« ${catalogue.modeles[id].nom} » convient pour ${catalogue.roles[agent].libelle}.`,
      );
      return 0;
    }
    if (action === '--coherence') {
      const ecarts = coherence(catalogue);
      if (ecarts.length) {
        console.error(
          `[modeles] Fichiers d'agents différents de la sélection : ${ecarts.join(', ')}. Lancez « npm run modeles -- --appliquer ».`,
        );
        return 1;
      }
      console.log('[modeles] Fichiers d’agents conformes à la sélection.');
      return 0;
    }
    if (action === '--appliquer') {
      const confirmer = reste.includes('--confirmer');
      const choix = Object.fromEntries(
        reste
          .filter((a) => a.includes('='))
          .map((a) => a.split('=').map((s) => s.trim()))
          .map(([agent, id]) => [agent, id]),
      );
      const { selection, fichiers, notes, bloquants } = planifier(catalogue, choix, { confirmer });
      if (bloquants.length) {
        console.error(`[modeles] À confirmer avec l'utilisateur, puis relancer avec --confirmer :\n- ${bloquants.join('\n- ')}`);
        return 2;
      }
      for (const [f, texte] of fichiers) writeFileSync(f, texte);
      writeFileSync(chemin, `${JSON.stringify({ ...catalogue, selection }, null, 2)}\n`);
      // Mise au format (prettier local) : le hook de commit refuse un fichier mal formaté.
      const prettier = 'node_modules/prettier/bin/prettier.cjs';
      if (existsSync(prettier)) spawnSync(process.execPath, [prettier, '--write', '--log-level', 'warn', chemin], { stdio: 'inherit' });
      notes.forEach((n) => console.log(`[modeles] ${n}`));
      console.log(etat({ ...catalogue, selection }));
      console.log('[modeles] Fichiers protégés modifiés : validation par l’utilisateur (npm run garde-fous:valider "Modèles des agents").');
      return 0;
    }
    throw new Error(`Option inconnue : « ${action} ».`);
  } catch (e) {
    console.error(`[modeles] ${e.message}`);
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(principal(process.argv.slice(2)));
