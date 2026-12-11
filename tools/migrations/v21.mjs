// Adaptation v21 (validation manuelle et score qualité). Le rôle « qualite » (valide les critères du module Qualité,
// n'écrit jamais dans les données des projets) est ajouté à `src/parametres.ts` de l'application s'il n'y est pas :
// choix D4 du mainteneur du kit, rôle retirable ensuite (le module Qualité ne le réclame que s'il existe). Les statuts déjà saisis dans
// `docs/conformite/RGAA-AUDIT.json` sont repris dans `docs/conformite/VALIDATIONS.json`, à importer dans l'écran Qualité ›
// Validation (rien n'est perdu ; le fichier d'origine reste en place).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROLE =
  "  // Valide les critères qualité (module Qualité, v21) ; aucun droit d'écriture sur les données des projets. Retirable.\n  { code: 'qualite', libelle: 'Qualité', sansDroitDeResponsable: true },\n";

/** Texte de `src/parametres.ts` avec le rôle « qualite » ajouté, ou `null` s'il y est déjà ou si le fichier n'a pas la forme attendue. */
export function ajouterRoleQualite(texte) {
  const debut = texte.indexOf('export const ROLES_APPLICATION');
  if (debut < 0) return null;
  const fin = texte.indexOf('] as const', debut);
  if (fin < 0) return null;
  const liste = texte.slice(debut, fin);
  if (/code:\s*['"]qualite['"]/.test(liste)) return null;
  // Avant « lecteur » s'il existe (les rôles vont du plus large au plus restreint), sinon en fin de liste.
  const lecteur = /\n(\s*)\{\s*code:\s*['"]lecteur['"]/.exec(liste);
  if (lecteur) {
    const position = debut + lecteur.index + 1;
    return texte.slice(0, position) + ROLE + texte.slice(position);
  }
  const avantFin = texte.slice(0, fin).replace(/,?\s*$/, ',\n');
  return avantFin + ROLE + texte.slice(fin);
}

const STATUT_REPONSE = { conforme: 'oui', 'non-conforme': 'non', 'non-applicable': 'na' };

/**
 * Fichier d'échange des validations repris d'un audit RGAA (format de RGAA-AUDIT.json) : un échantillon d'un seul écran
 * « Application entière », une réponse par critère évalué. `null` si aucun critère n'est évalué.
 */
export function repriseRgaa(audit, aujourdhui) {
  const criteres = Object.entries(audit?.criteres ?? {}).filter(([, c]) => STATUT_REPONSE[c?.statut]);
  if (criteres.length === 0) return null;
  const le = /^\d{4}-\d{2}-\d{2}$/.test(audit.date ?? '') ? audit.date : aujourdhui;
  const par =
    typeof audit.auditeur === 'string' && audit.auditeur.trim() && audit.auditeur !== 'à confirmer' ? audit.auditeur.trim() : 'reprise v21';
  const enregistrements = [
    {
      id: 'ECH-001',
      type: 'echantillon',
      ecrans: [{ id: 'application', nom: 'Application entière (reprise de RGAA-AUDIT.json)' }],
      par,
      le,
    },
    ...criteres.map(([numero, c], i) => {
      const reponse = STATUT_REPONSE[c.statut];
      const commentaire = typeof c.commentaire === 'string' ? c.commentaire.trim() : '';
      return {
        id: `VQ-${String(i + 1).padStart(3, '0')}`,
        type: 'validation',
        critere: `rgaa-${numero}`,
        ecran: 'application',
        reponse,
        // Ni preuve ni justification inventées : un « Oui » repris reste « non évalué » jusqu'à ce qu'une preuve soit ajoutée.
        justification: commentaire,
        preuve: '',
        par,
        le,
      };
    }),
  ];
  return { format: 1, exporteLe: aujourdhui, enregistrements };
}

export async function migrer({ racine, journal, aujourdhui = new Date().toISOString().slice(0, 10) }) {
  const audit = join(racine, 'docs', 'conformite', 'RGAA-AUDIT.json');
  const validations = join(racine, 'docs', 'conformite', 'VALIDATIONS.json');
  if (existsSync(audit) && !existsSync(validations)) {
    let lu = null;
    try {
      lu = JSON.parse(readFileSync(audit, 'utf8'));
    } catch {
      journal('docs/conformite/RGAA-AUDIT.json illisible : aucune reprise dans VALIDATIONS.json.');
    }
    const fichier = lu && repriseRgaa(lu, aujourdhui);
    if (fichier) {
      writeFileSync(validations, `${JSON.stringify(fichier, null, 2)}\n`);
      journal(
        `docs/conformite/VALIDATIONS.json : ${fichier.enregistrements.length - 1} statut(s) RGAA repris de RGAA-AUDIT.json, sur un écran « Application entière ». À importer dans Qualité › Validation et score (bouton Importer). Les « Oui » repris restent « non évalués » tant qu'une preuve n'est pas ajoutée, les « Non applicable » tant qu'une justification manque ; puis compléter écran par écran.`,
      );
    }
  }
  const chemin = join(racine, 'src', 'parametres.ts');
  if (!existsSync(chemin)) return;
  const texte = readFileSync(chemin, 'utf8');
  const suivant = ajouterRoleQualite(texte);
  if (suivant === null && /code:\s*['"]qualite['"]/.test(texte)) {
    journal(
      'src/parametres.ts : un rôle « qualite » existait déjà. Depuis la v21, ce code a un sens réservé : il valide les critères qualité, écrit dans _qualite/ (rôle global) et n’écrit plus dans les données des projets (V2, V3). Vérifier que c’est voulu, sinon renommer l’ancien rôle.',
    );
    return;
  }
  if (suivant === null) {
    if (!/code:\s*['"]qualite['"]/.test(texte))
      journal('src/parametres.ts : forme inattendue, rôle « qualite » non ajouté (à ajouter à la main si le module Qualité est utilisé).');
    return;
  }
  writeFileSync(chemin, suivant);
  journal(
    'src/parametres.ts : rôle « Qualité » ajouté (valide les critères qualité, sans écriture sur les projets). Pour le retirer, supprimer sa ligne.',
  );
}
