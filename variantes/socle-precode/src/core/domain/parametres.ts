/**
 * Lecture et contrôle des paramètres de l'application (`src/parametres.ts`) : mot qui désigne un projet, cohérence des
 * rôles et des sections. Fonctions pures.
 */
import { ANCIENS_CODES_ROLES, MOT_PROJET, ROLE_PAR_DEFAUT, ROLES_APPLICATION, SECTIONS_MENU, type DefinitionRole } from '@/parametres';

interface Mot {
  readonly singulier: string;
  readonly pluriel: string;
  readonly feminin: boolean;
}

const majuscule = (t: string): string => t.charAt(0).toLocaleUpperCase('fr-FR') + t.slice(1);
const voyelle = (t: string): boolean => /^[aeiouyhàâéèêëîïôöûü]/i.test(t);

/** Le mot, au singulier ou au pluriel, avec ou sans majuscule : « projet », « Espaces »… */
export function motProjet(options: { pluriel?: boolean; majuscule?: boolean } = {}, mot: Mot = MOT_PROJET): string {
  const t = options.pluriel ? mot.pluriel : mot.singulier;
  return options.majuscule ? majuscule(t) : t;
}

/** « de projet », « d’espace » (élision devant une voyelle). */
export function deProjet(mot: Mot = MOT_PROJET): string {
  return voyelle(mot.singulier) ? `d’${mot.singulier}` : `de ${mot.singulier}`;
}

/** Contrôle des paramètres : liste des problèmes (vide = cohérent). */
export function problemesParametres(
  p: {
    roles: readonly DefinitionRole[];
    roleParDefaut: string;
    anciensCodes: Readonly<Record<string, string>>;
    sections: readonly string[];
    mot: Mot;
  } = {
    roles: ROLES_APPLICATION,
    roleParDefaut: ROLE_PAR_DEFAUT,
    anciensCodes: ANCIENS_CODES_ROLES,
    sections: SECTIONS_MENU,
    mot: MOT_PROJET,
  },
): string[] {
  const problemes: string[] = [];
  const codes = p.roles.map((r) => r.code);
  if (!codes.includes('admin')) problemes.push('le rôle « admin » est obligatoire');
  for (const r of p.roles) {
    if (!/^[a-z][a-z0-9_-]*$/.test(r.code)) problemes.push(`code de rôle invalide : « ${r.code} » (minuscules, chiffres, - et _)`);
    if (!r.libelle.trim()) problemes.push(`rôle « ${r.code} » sans libellé`);
  }
  for (const c of new Set(codes.filter((c, i) => codes.indexOf(c) !== i))) problemes.push(`rôle en double : « ${c} »`);
  if (!codes.includes(p.roleParDefaut)) problemes.push(`rôle par défaut inconnu : « ${p.roleParDefaut} »`);
  for (const [ancien, actuel] of Object.entries(p.anciensCodes)) {
    if (codes.includes(ancien)) problemes.push(`ancien code « ${ancien} » encore utilisé comme rôle`);
    if (!codes.includes(actuel)) problemes.push(`ancien code « ${ancien} » relu vers un rôle inconnu : « ${actuel} »`);
  }
  for (const s of ['Accueil', 'Données'])
    if (!p.sections.includes(s)) problemes.push(`section de menu « ${s} » obligatoire (utilisée par le socle)`);
  for (const s of new Set(p.sections.filter((s, i) => p.sections.indexOf(s) !== i))) problemes.push(`section de menu en double : « ${s} »`);
  if (!p.mot.singulier.trim() || !p.mot.pluriel.trim()) problemes.push('MOT_PROJET : singulier et pluriel obligatoires');
  return problemes;
}

/** Arrête le démarrage si les paramètres sont incohérents (message lisible, fichier à corriger nommé). */
export function verifierParametres(): void {
  const problemes = problemesParametres();
  if (problemes.length) throw new Error(`src/parametres.ts incohérent : ${problemes.join(' ; ')}.`);
}
