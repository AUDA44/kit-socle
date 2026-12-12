import type { ReactElement, SVGProps } from 'react';

/** Jeu d'icônes SVG de la maquette (trait 1,8 par défaut, couleur = currentColor). */
const ICONES = {
  'tableau-de-bord': (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  tickets: (
    <>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="10" rx="1.5" />
      <rect x="17" y="4" width="4" height="13" rx="1.5" />
    </>
  ),
  iterations: <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />,
  gantt: <path d="M3 6h10M7 12h11M5 18h8" strokeWidth={2.6} />,
  'kanban-taches': <path d="M4 7l2 2 4-4M4 16l2 2 4-4M13 7h7M13 17h7" />,
  charge: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c.8-3.5 3.2-5 6-5s5.2 1.5 6 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c1.6.6 2.6 2.2 3 5" />
    </>
  ),
  campagnes: <path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9" />,
  cloture: <path d="M4 12h12M12 6l6 6-6 6M20 5v14" />,
  import: <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />,
  export: <path d="M12 15V3M7 8l5-5 5 5M4 19h16" />,
  admin: <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />,
  'chevron-bas': <path d="M7 10l5 5 5-5" />,
  'chevron-haut': <path d="M7 14l5-5 5 5" />,
  'chevron-droite': <path d="M9 6l6 6-6 6" />,
  'chevron-gauche': <path d="M15 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  recherche: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </>
  ),
  presentation: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  horloge: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  calendrier: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  cible: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  batiment: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M9 7h1M14 7h1M9 11h1M14 11h1M10 21v-6h4v6" />
    </>
  ),
  poignee: (
    <>
      <circle cx="8" cy="5" r="1" />
      <circle cx="16" cy="5" r="1" />
      <circle cx="8" cy="12" r="1" />
      <circle cx="16" cy="12" r="1" />
      <circle cx="8" cy="19" r="1" />
      <circle cx="16" cy="19" r="1" />
    </>
  ),
  deplier: <path d="M7 9l5-5 5 5M7 15l5 5 5-5" />,
  replier: <path d="M7 4l5 5 5-5M7 20l5-5 5 5" />,
  annuler: <path d="M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-2" />,
  filtre: <path d="M4 5h16l-6 8v5l-4 2v-7z" />,
  fermer: <path d="M6 6l12 12M18 6L6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  coche: <path d="M5 12l5 5 9-10" />,
  jalon: <path d="M12 2l10 10-10 10L2 12z" fill="currentColor" stroke="none" />,
  dossier: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  deconnexion: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
  soleil: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  lune: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" />
      <path d="M7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  alerte: <path d="M12 4l9 16H3zM12 10v4M12 17h.01" />,
  verrou: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  conflit: <path d="M7 4v12M4 13l3 3 3-3M17 20V8M14 11l3-3 3 3" />,
  utilisateur: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
    </>
  ),
  cloche: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />,
  'plus-horizontal': (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
  modifier: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  supprimer: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  lien: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  copier: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
    </>
  ),
  envoyer: <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5 21 3z" />,
  introuvable: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5M8.5 8.5l5 5M13.5 8.5l-5 5" />
    </>
  ),
} satisfies Record<string, ReactElement>;

export type NomIcone = keyof typeof ICONES;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  nom: NomIcone;
  taille?: number;
  /** Libellé accessible ; sans libellé, l'icône est décorative (aria-hidden). */
  titre?: string;
  epaisseur?: number;
}

export function Icon({ nom, taille = 18, titre, epaisseur = 1.8, ...reste }: IconProps) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={epaisseur}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(titre ? { role: 'img', 'aria-label': titre } : { 'aria-hidden': true })}
      {...reste}
      style={{ flex: 'none', ...reste.style }}
    >
      {ICONES[nom]}
    </svg>
  );
}

export const NOMS_ICONES = Object.keys(ICONES) as NomIcone[];
