/**
 * Brouillon de déclaration d'écoconception (RGESN 2024), au plan du modèle publié par l'Arcep : résumé (critères validés
 * et non validés, score d'avancement, référent du critère 1.3), puis détail du diagnostic par famille. Le modèle ne fixe
 * aucune formule de score : le kit retient « critères satisfaits / critères applicables » et le dit.
 */
import type { CritereManuel } from './criteres';
import { LIBELLES_ETAT, type Etat, type ValidationCritere } from './validation';

export const MODELE_DECLARATION_RGESN =
  'https://www.arcep.fr/fileadmin/user_upload/nos-sujets/environnement/rgesn_2024_exemple_declaration_ecoconception.html';
export const PAGE_RGESN =
  'https://www.arcep.fr/la-regulation/grands-dossiers-thematiques-transverses/lempreinte-environnementale-du-numerique/referentiel-general-de-lecoconception-des-services-numeriques.html';

const FAMILLES_RGESN = [
  'Stratégie',
  'Spécifications',
  'Architecture',
  'Expérience et interface utilisateur',
  'Contenus',
  'Frontend',
  'Backend',
  'Hébergement',
  'Algorithmie',
];

export interface LigneDeclaration {
  critere: CritereManuel;
  etat: Etat;
  reponse?: ValidationCritere | undefined;
}

/** Texte saisi, sur une ligne et sans HTML ni tableau cassé. */
const texte = (t: string) =>
  t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '\\|')
    .replace(/\s*\n\s*/g, ' ');

const SATISFAIT: readonly Etat[] = ['prouve', 'declare'];

/** Brouillon Markdown de la déclaration d'écoconception. */
export function declarationRgesn(application: string, date: string, lignes: readonly LigneDeclaration[]): string {
  const rgesn = lignes.filter((l) => l.critere.famille === 'rgesn');
  const valides = rgesn.filter((l) => SATISFAIT.includes(l.etat));
  const nonApplicables = rgesn.filter((l) => l.etat === 'na');
  const nonValides = rgesn.filter((l) => !SATISFAIT.includes(l.etat) && l.etat !== 'na');
  const applicables = valides.length + nonValides.length;
  const score = applicables ? Math.round((100 * valides.length) / applicables) : null;
  const numeros = (ls: readonly LigneDeclaration[]) => (ls.length ? ls.map((l) => l.critere.numero).join(', ') : 'aucun');
  const referent = rgesn.find((l) => l.critere.numero === '1.3');
  const referentTexte =
    referent && SATISFAIT.includes(referent.etat) && referent.reponse
      ? texte(referent.reponse.justification || referent.reponse.preuve)
      : 'à compléter (critère 1.3 non validé)';
  const detail = FAMILLES_RGESN.map((nom, i) => {
    const ls = rgesn.filter((l) => l.critere.numero.split('.')[0] === String(i + 1));
    const lignesTableau = ls.map(
      (l) =>
        `| ${l.critere.numero} | ${texte(l.critere.titre)} | ${LIBELLES_ETAT[l.etat]} | ${l.reponse ? texte([l.reponse.justification, l.reponse.preuve].filter(Boolean).join(' · ')) : ''} |`,
    );
    return `### ${i + 1}. ${nom}\n\n| Critère | Intitulé (résumé par le kit) | État | Justification, preuve |\n|---|---|---|---|\n${lignesTableau.join('\n')}`;
  }).join('\n\n');
  return `# Déclaration d’écoconception de ${texte(application)} (brouillon du ${date})

> Brouillon généré par le Kit Socle (onglet Qualité › Validation et score), au plan du [modèle de l’Arcep](${MODELE_DECLARATION_RGESN}). Référentiel : RGESN 2024 ([page officielle](${PAGE_RGESN})). Les intitulés sont résumés : se reporter au texte officiel. À relire et compléter avant toute publication.

## Résumé

**Objectif** : à compléter (présentation du service et de ses objectifs d’écoconception).

**Critères validés** (${valides.length}) : ${numeros(valides)}.

**Critères non validés** (${nonValides.length}) : ${numeros(nonValides)}.

**Critères non applicables** (${nonApplicables.length}) : ${numeros(nonApplicables)}.

**Score d’avancement** : ${score === null ? 'non calculable (aucun critère applicable)' : `${score} % (${valides.length} critères satisfaits sur ${applicables} applicables, au ${date})`}. Le modèle de l’Arcep ne fixe pas de formule : celle-ci est le choix du kit. Score précédent et cible à deux ans : à compléter.

**Plan d’avancement** : à compléter (actions prioritaires, fréquence des revues).

**Chemins critiques et unités fonctionnelles** : à compléter (date du diagnostic, échantillons évalués).

**Référent en écoconception (critère 1.3)** : ${referentTexte}.

## Détail du diagnostic

${detail}
`;
}
