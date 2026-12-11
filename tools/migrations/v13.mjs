// Adaptation v13 (socle générique), lancée par « npm run kit:mettre-a-jour » pour une application en version antérieure :
// - rôles renommés dans le code de l'application : chef_projet → gestionnaire, equipe et recetteur → contributeur
//   (les fichiers de données sont relus sans adaptation : le socle convertit les anciens rôles à la lecture) ;
// - fonctions propres à Pilote retirées du socle (référentiels de recette, absences, capacité, profils de tickets,
//   classeurs Pilote) : leurs usages dans l'application sont signalés, à adapter avec l'IA (listes du projet, module).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const ROLES = { chef_projet: 'gestionnaire', equipe: 'contributeur', recetteur: 'contributeur' };
const RETIRES = [
  [/@core\/referentiels/, 'référentiels de recette (→ listes du projet : listeDuProjet, @core/projet)'],
  [
    /actionsAbsences|absences\.json|calendar\/capacite|tempsTravail|suiviCharge/,
    'absences, temps partiel ou capacité (→ à construire dans un module)',
  ],
  [/profilsTickets|valeursDefautTicket|typeRecette/, 'valeurs par défaut des tickets (→ champs propres au module)'],
  [/typeClasseur|ALIAS_ENTETES|exportListes/, 'classeurs Excel de Pilote (→ alias de colonnes fournis par le module)'],
  [/seuilsGoNoGo|joursAVenir|prefixeTicket/, 'Go/No-Go, fenêtre « À venir » ou préfixes de tickets'],
];

/** Remplace les anciens rôles écrits comme valeurs ('chef_projet', "equipe", R.recetteur, rôle: chef_projet). */
export function renommerRoles(texte) {
  let r = texte;
  for (const [ancien, nouveau] of Object.entries(ROLES))
    r = r
      .replace(new RegExp(`(['"\`])${ancien}\\1`, 'g'), `$1${nouveau}$1`)
      .replace(new RegExp(`\\bR\\.${ancien}\\b`, 'g'), `R.${nouveau}`);
  // Alias courts des anciennes matrices de test (R.chef pour chef_projet), puis doublons nés de la fusion
  // equipe + recetteur → contributeur ([R.contributeur, R.contributeur] → [R.contributeur]).
  r = r.replace(/\bR\.chef\b/g, 'R.gestionnaire');
  for (const role of new Set(Object.values(ROLES)))
    r = r
      .replace(new RegExp(`\\bR\\.${role}(, R\\.${role}\\b)+`, 'g'), `R.${role}`)
      .replace(new RegExp(`(['"])${role}\\1(, \\1${role}\\1)+`, 'g'), `$1${role}$1`);
  return r;
}

export async function migrer({ racine, journal, fichiersApplication = [] }) {
  for (const chemin of fichiersApplication) {
    if (!/^(src|server|tests|supabase)\/.*\.(ts|tsx|mjs|js|json|sql)$/.test(chemin)) continue;
    const fichier = join(racine, chemin);
    const texte = readFileSync(fichier, 'utf8');
    const renomme = renommerRoles(texte);
    if (renomme !== texte) {
      writeFileSync(fichier, renomme);
      journal(`rôles renommés dans ${chemin}`);
    }
    for (const [motif, quoi] of RETIRES) if (motif.test(renomme)) journal(`à adapter dans ${chemin} : ${quoi}`);
  }
}
