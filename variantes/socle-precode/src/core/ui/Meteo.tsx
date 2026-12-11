import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { Tag, type TonTag } from './Tag';

/** État de santé d'un objet suivi (projet, contrat, chantier…) : la couleur n'est jamais seule (icône et libellé). */
export type NiveauMeteo = 'vert' | 'orange' | 'rouge' | 'aucun';

export const LIBELLES_METEO: Readonly<Record<NiveauMeteo, string>> = {
  vert: 'Dans les clous',
  orange: 'À surveiller',
  rouge: 'En dérive',
  aucun: 'Non démarré',
};
export const TONS_METEO: Readonly<Record<NiveauMeteo, TonTag>> = {
  vert: 'succes',
  orange: 'avertissement',
  rouge: 'danger',
  aucun: 'neutre',
};
const ORDRE: Readonly<Record<NiveauMeteo, number>> = { rouge: 0, orange: 1, vert: 2, aucun: 3 };
/** Rang de tri : rouge d'abord, « non démarré » en dernier. */
export const ordreMeteo = (n: NiveauMeteo): number => ORDRE[n];

/** Soleil, soleil voilé, orage, cercle en pointillés (trait 2, comme Icon). */
const TRACES: Readonly<Record<NiveauMeteo, ReactNode>> = {
  vert: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </>
  ),
  orange: (
    <>
      <path d="M8.5 3.5v1.6M3.6 8.5h1.6M5 5l1.1 1.1M13.4 5l-1.1 1.1" />
      <path d="M5.6 11.6a3.6 3.6 0 0 1 6.3-3.3" />
      <path d="M8 20h9.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" />
    </>
  ),
  rouge: (
    <>
      <path d="M7 16.5a3.5 3.5 0 0 1 .3-7 5 5 0 0 1 9.6-1.2 3.5 3.5 0 0 1 .6 7" />
      <path d="M12.5 12.5l-2.5 4h3.5l-2.5 4.5" />
    </>
  ),
  aucun: <circle cx="12" cy="12" r="8" strokeDasharray="3 3.2" />,
};

export function IconeMeteo({ niveau, taille = 14 }: { niveau: NiveauMeteo; taille?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      {TRACES[niveau]}
    </svg>
  );
}

export interface MeteoProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  niveau: NiveauMeteo;
  /** Libellés propres à l'application (défaut : Dans les clous, À surveiller, En dérive, Non démarré). */
  libelles?: Partial<Record<NiveauMeteo, string>>;
  /** `complet` : icône et libellé ; `icone` : libellé pour les lecteurs d'écran et en info-bulle (tableaux denses). */
  affichage?: 'complet' | 'icone';
  /** Raison ajoutée au nom accessible et à l'info-bulle (« dérive +12 % »). */
  motif?: string;
}

/** Pastille de météo d'un objet suivi : icône, libellé et couleur de statut. */
export function Meteo({ niveau, libelles, affichage = 'complet', motif, className, title, ...reste }: MeteoProps) {
  const libelle = libelles?.[niveau] ?? LIBELLES_METEO[niveau];
  const complet = motif ? `${libelle} : ${motif}` : libelle;
  return (
    <Tag
      ton={TONS_METEO[niveau]}
      data-meteo={niveau}
      title={title ?? (affichage === 'icone' || motif ? complet : undefined)}
      className={cx('inline-flex items-center gap-1 whitespace-nowrap', className)}
      {...reste}
    >
      <IconeMeteo niveau={niveau} />
      {affichage === 'icone' ? <span className="sr-only">{complet}</span> : <span>{libelle}</span>}
      {affichage === 'complet' && motif ? <span className="sr-only"> : {motif}</span> : null}
    </Tag>
  );
}
