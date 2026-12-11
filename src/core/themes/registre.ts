import { z } from 'zod';
import { CATALOGUE_IMPORTE } from './catalogue.genere';
import type { ThemeDefinition } from './types';
import { MODE_SOBRE_PAR_DEFAUT } from './sobriete';

export type { ModeAffichage, ThemeDefinition } from './types';

/** Variables qui changent avec le mode : définies dans [data-theme='x'] ET [data-theme='x'][data-mode='sombre']. */
export const VARIABLES_THEME = [
  '--bg',
  '--bg-degrade',
  '--ink',
  '--muted',
  '--accent',
  '--on-accent',
  '--surface',
  '--surface-opaque',
  '--surface-plate',
  '--surface-line',
  '--surface-shadow',
  '--line',
  '--row-line',
  '--track',
  '--chip',
  '--chip-line',
  '--side',
  '--side-ink',
  '--side-muted',
  '--side-line',
  '--field',
  '--field-line',
  '--positive',
  '--negative',
  '--chart-line',
  '--chart-area',
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--statut-ok-bg',
  '--statut-ok-fg',
  '--statut-ok-bd',
  '--statut-attente-bg',
  '--statut-attente-fg',
  '--statut-attente-bd',
  '--statut-echec-bg',
  '--statut-echec-fg',
  '--statut-echec-bd',
  '--nav-actif',
  '--nav-actif-bord',
  '--logo-bg',
  '--logo-fg',
  '--progress',
  '--halo-1',
  '--halo-2',
  '--halo-3',
] as const;

/** Variables propres au thème, communes aux deux modes : définies dans [data-theme='x']. */
export const VARIABLES_THEME_COMMUNES = [
  '--font-body',
  '--font-display',
  '--display-weight',
  '--display-track',
  '--surface-blur',
  '--radius-surface',
  '--r-panel',
  '--r-ctl',
  '--r-nav',
  '--r-avatar',
  '--r-logo',
  '--nav-bar',
  '--accent-glow',
] as const;

const THEMES_SOCLE: ThemeDefinition[] = [
  {
    id: 'classique',
    nom: 'Classique',
    categorie: 'Essentiels',
    description: 'Surfaces pleines, menu sombre.',
    pastilles: ['#4F46E5', '#12152A', '#F3F4F9'],
    halos: false,
    animation: null,
    effet: null,
    masque: false,
    actifParDefaut: true,
    apercu: {
      clair: { fond: '#F3F4F9', surface: '#FFFFFF', bordure: '#E2E5EF', menu: '#12152A', accent: '#4F46E5' },
      sombre: { fond: '#0E1020', surface: '#171A2E', bordure: '#2A2F4D', menu: '#0A0C18', accent: '#818CF8' },
    },
  },
  {
    id: 'glassy',
    nom: 'Glassy',
    categorie: 'Essentiels',
    description: 'Verre dépoli, halos colorés, couleur du socle.',
    pastilles: ['#4F46E5', '#23A99B', '#D4628F'],
    halos: true,
    animation: null,
    effet: null,
    masque: false,
    actifParDefaut: true,
    apercu: {
      clair: {
        fond: '#EDEFF7',
        surface: 'rgba(255,255,255,0.55)',
        bordure: 'rgba(255,255,255,0.85)',
        menu: 'rgba(255,255,255,0.55)',
        accent: '#4F46E5',
      },
      sombre: {
        fond: '#0A0E1F',
        surface: 'rgba(255,255,255,0.07)',
        bordure: 'rgba(255,255,255,0.16)',
        menu: 'rgba(255,255,255,0.07)',
        accent: '#818CF8',
      },
    },
  },
];

export const THEMES: readonly ThemeDefinition[] = [...THEMES_SOCLE, ...CATALOGUE_IMPORTE];

export const THEME_PAR_DEFAUT = 'classique';

export function themeParId(id: string): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? (THEMES.find((t) => t.id === THEME_PAR_DEFAUT) as ThemeDefinition);
}

/** Thèmes proposables (hors variantes internes), dans l'ordre du registre. */
export function themesProposables(): ThemeDefinition[] {
  return THEMES.filter((t) => !t.masque);
}

/**
 * Paramètres d'apparence de l'application : un seul document (collection « parametres », id « apparence »),
 * modifiable uniquement avec le droit « admin.apparence ». Le choix de chaque utilisateur (parmi les thèmes
 * autorisés) est ajouté par la tâche S16.
 */
export const parametresApparenceSchema = z.object({
  theme: z.string().min(1).default(THEME_PAR_DEFAUT),
  /** 'utilisateur' : chacun choisit clair ou sombre (défaut : réglage du poste). */
  mode: z.enum(['utilisateur', 'clair', 'sombre']).default('utilisateur'),
  /** Décor du thème (halos, décors animés). Désactivé par défaut en mode sobre (choix D7, sobriete.ts). */
  decor: z.boolean().default(!MODE_SOBRE_PAR_DEFAUT),
  /** Impose la transparence réduite à tous les postes. Activée par défaut en mode sobre (choix D7). */
  transparenceReduite: z.boolean().default(MODE_SOBRE_PAR_DEFAUT),
  /** Thèmes que les utilisateurs peuvent choisir ; vide = ceux marqués actifParDefaut. */
  themesAutorises: z.array(z.string()).default([]),
  /** Active automatiquement le thème de saison pendant sa période (si autorisé). */
  saisonsAuto: z.boolean().default(false),
});
export type ParametresApparence = z.infer<typeof parametresApparenceSchema>;

export const PARAMETRES_APPARENCE_DEFAUT: ParametresApparence = parametresApparenceSchema.parse({});

export const DROIT_APPARENCE = 'admin.apparence';
