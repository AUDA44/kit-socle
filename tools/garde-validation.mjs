// Hook « UserPromptSubmit » de Claude Code (déclaré dans .claude/settings.json), v24.4.
// Claude Code le lance sur chaque message envoyé dans le chat, avant que l'agent le lise. Quand le message est la seule
// ligne « je valide les garde-fous CODE : motif », où CODE est le code à 6 caractères affiché par le résumé
// (npm run garde-fous:resume) pour l'état exact des garde-fous, il écrit un ticket à usage unique
// (coffre hors du projet, tools/coffre.mjs), lié à cet état et valable 30 minutes ; l'agent lance ensuite
// « npm run garde-fous:confirmer », qui exige ce ticket. Ne bloque jamais le message (code 0 dans tous les cas).
// v24.9 : le même hook capte « j'autorise CODE : action » (autorisation ponctuelle, tools/autorisation.mjs).
// L'agent ne peut pas lancer ce hook lui-même (tools/garde-claude.mjs refuse toute commande qui le cite) ; le hook
// exige aussi l'entrée envoyée par Claude Code (événement UserPromptSubmit, journal de la conversation hors du projet).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { traiterAutorisation } from './autorisation.mjs';
import { laisserTrace } from './coffre.mjs';
import { cheminTicket, etatGardeFous, verifier } from './garde-fous.mjs';
import { estPrincipal } from './principal.mjs';

/** Phrase de validation, seule dans le message : « je valide les garde-fous 3F9A2C : motif » (casse souple). */
export const PHRASE = /^\s*je\s+valide\s+les\s+garde[-\s]?fous\s+([0-9a-f]{6})\s*[:—–-]\s*(\S.{2,})$/i;
/** Motifs qui disent le contraire d'une validation (« non », « pas encore », « après ta relecture »…). */
export const NEGATION = /^(non|pas|plus tard|attends?|stop)\b|\bpas encore\b|\bne\b.*\bpas\b|\bapr[eè]s\b|\bsauf\b|\bsi\b|\?\s*$/i;

/** { code, motif } de la phrase, ou null si le message n'est pas une validation (une seule ligne, sans retour chariot). */
export function lirePhrase(message) {
  const texte = String(message ?? '')
    .replace(/\r/g, '')
    .trim();
  if (texte.includes('\n')) return null;
  const m = PHRASE.exec(texte);
  return m ? { code: m[1].toUpperCase(), motif: m[2].trim().slice(0, 200), phrase: texte.slice(0, 300) } : null;
}
/** Motif de la phrase, ou null. */
export const motifDe = (message) => lirePhrase(message)?.motif ?? null;

/** L'entrée vient-elle de Claude Code pour un vrai message (et non d'une commande lancée par l'agent) ? */
export function refusEntree(entree, racine) {
  if (entree?.hook_event_name !== 'UserPromptSubmit') return 'entrée sans événement UserPromptSubmit';
  const journal = entree.transcript_path;
  if (typeof journal !== 'string' || !isAbsolute(journal) || !journal.endsWith('.jsonl') || !existsSync(journal))
    return 'journal de la conversation absent';
  const rel = relative(resolve(racine), resolve(journal));
  if (!rel.startsWith('..') && !isAbsolute(rel)) return 'journal de la conversation dans le projet';
  // Journaux de Claude Code : <dossier de configuration>/projects/… (~/.claude par défaut, ou CLAUDE_CONFIG_DIR).
  const configuration = process.env.CLAUDE_CONFIG_DIR ? resolve(process.env.CLAUDE_CONFIG_DIR) : null;
  const normalise = resolve(journal).split(sep).join('/');
  const dansConfiguration = configuration
    ? normalise.startsWith(`${configuration.split(sep).join('/')}/projects/`)
    : /\/\.claude\/projects\//.test(normalise);
  if (!dansConfiguration) return 'journal de la conversation hors du dossier de Claude Code';
  return null;
}

/** Traite un message ; rend le texte ajouté au contexte de l'agent (ou null). */
export function traiter(racine, message, maintenant = new Date()) {
  const lu = lirePhrase(message);
  if (lu === null) {
    if (/je\s+valide\s+les\s+garde/i.test(String(message ?? '')))
      return '[garde-fous] Phrase de validation non reconnue : elle doit être seule dans le message, avec le code du résumé (« je valide les garde-fous CODE : motif »). Aucun ticket créé.';
    return null;
  }
  if (NEGATION.test(lu.motif))
    return '[garde-fous] Le motif ressemble à un refus ou à une condition : aucun ticket créé. Pour valider, écrire seulement « je valide les garde-fous CODE : motif ».';
  const ecarts = verifier(racine, { strict: true }).ecarts;
  if (ecarts.length === 0)
    return '[garde-fous] Phrase de validation reçue, mais aucun garde-fou n’est en attente : rien à valider, aucun ticket créé.';
  const etat = etatGardeFous(racine);
  if (etat.slice(0, 6).toUpperCase() !== lu.code)
    return `[garde-fous] Le code ${lu.code} ne correspond pas à l’état actuel des garde-fous (ils ont changé depuis le résumé, ou le code est faux) : aucun ticket créé. Montrer de nouveau le résumé (npm run garde-fous:resume).`;
  const ticket = {
    cree: maintenant.toISOString(),
    motif: lu.motif,
    phrase: lu.phrase,
    etat,
    demandes: ecarts.map((e) => `${e.fichier} (${e.nature})`),
  };
  const chemin = cheminTicket(racine);
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, `${JSON.stringify(ticket, null, 2)}\n`);
  return `[garde-fous] Validation par l’utilisateur captée par le hook (${ecarts.length} demande(s), code ${lu.code}, motif « ${lu.motif} », valable 30 minutes pour cet état exact). Lancer maintenant « npm run garde-fous:confirmer », sans rien modifier avant.`;
}

if (estPrincipal(import.meta.url)) {
  try {
    const entree = JSON.parse(readFileSync(0, 'utf8') || '{}');
    const racine = process.env.CLAUDE_PROJECT_DIR ?? resolve(fileURLToPath(import.meta.url), '..', '..');
    const refus = refusEntree(entree, racine);
    if (!refus) laisserTrace(racine);
    const texte = refus
      ? /je\s+valide\s+les\s+garde|autorise\s+[0-9a-f]{6}/i.test(String(entree.prompt ?? ''))
        ? `[garde-fous] Phrase de validation ou d’autorisation ignorée (${refus}) : aucun ticket créé.`
        : null
      : (traiter(racine, entree.prompt) ?? traiterAutorisation(racine, entree.prompt));
    if (texte) console.log(texte);
  } catch (erreur) {
    // Jamais de blocage du message de l'utilisateur ; l'agent saura que la validation n'a pas été captée.
    console.log(`[garde-fous] Phrase de validation non traitée (${erreur.message}) : valider au terminal (npm run garde-fous:valider).`);
  }
  process.exit(0);
}
