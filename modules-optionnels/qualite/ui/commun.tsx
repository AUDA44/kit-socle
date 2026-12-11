import { Tag, cx, type TonTag } from '@core/ui';
import {
  definitionDomaine,
  LIBELLES_FIABILITE,
  LIBELLES_STATUT,
  type Fiabilite,
  type IdDomaine,
  type Statut,
  type TonDomaine,
} from '../domain/rapport';

/** Classes de pastille (fond + texte) par ton de domaine : uniquement des jetons de thème. */
const PASTILLE_DOMAINE: Record<TonDomaine, string> = {
  info: 'bg-info-bg text-info',
  accent: 'bg-accent-soft text-accent-soft-ink',
  'nat-demande': 'bg-nat-demande-bg text-nat-demande',
  success: 'bg-success-bg text-success',
  'rec-campagne': 'bg-rec-campagne-bg text-rec-campagne',
  'rec-reportee': 'bg-rec-reportee-bg text-rec-reportee',
  'nat-anomalie': 'bg-nat-anomalie-bg text-nat-anomalie',
  neutral: 'bg-neutral-bg text-neutral',
};

/** Variable CSS de la couleur d'un domaine (tracés SVG et liseré du domaine choisi). */
export const COULEUR_DOMAINE: Record<TonDomaine, string> = {
  info: 'var(--info)',
  accent: 'var(--accent)',
  'nat-demande': 'var(--nat-demande)',
  success: 'var(--success)',
  'rec-campagne': 'var(--rec-campagne)',
  'rec-reportee': 'var(--rec-reportee)',
  'nat-anomalie': 'var(--nat-anomalie)',
  neutral: 'var(--neutral)',
};

export const TON_FIABILITE: Record<Fiabilite, TonTag> = {
  verifie: 'succes',
  heuristique: 'avertissement',
  declaratif: 'campagne',
  indicatif: 'info',
};

export const CLASSES_STATUT: Record<Statut, string> = {
  nonconforme: 'bg-danger-bg text-danger',
  ameliorer: 'bg-warning-bg text-warning',
  ok: 'bg-success-bg text-success',
};

const ICONE_STATUT: Record<Statut, string> = {
  nonconforme: 'M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9L7.9 2zM12 8v4M12 16h.01',
  ameliorer: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  ok: 'M5 12l5 5L20 7',
};

export const ICONE_COCHE_CERCLE = 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3';
export const ICONE_PERSONNE = 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';
export const ICONE_INFO = 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01';

/** Icône à tracé libre (24 × 24), décorative. */
export function Trace({ chemin, taille = 18, epaisseur = 2 }: { chemin: string; taille?: number; epaisseur?: number }) {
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
      aria-hidden="true"
      focusable="false"
      style={{ flex: 'none' }}
    >
      <path d={chemin} />
    </svg>
  );
}

/** Pastille carrondie portant l'icône colorée d'un domaine. */
export function PastilleDomaine({ id, taille = 34 }: { id: IdDomaine; taille?: number }) {
  const d = definitionDomaine(id);
  return (
    <span
      className={cx('flex flex-none items-center justify-center', PASTILLE_DOMAINE[d.ton])}
      style={{ width: taille, height: taille, borderRadius: Math.round(taille / 3) }}
      aria-hidden="true"
    >
      <Trace chemin={d.icone} taille={Math.round(taille / 2)} />
    </span>
  );
}

/** Étiquette du domaine (nom sur sa couleur). */
export function TagDomaine({ id }: { id: IdDomaine }) {
  const d = definitionDomaine(id);
  return <span className={cx('rounded-md px-2 py-0.5 text-[12px] font-medium', PASTILLE_DOMAINE[d.ton])}>{d.nom}</span>;
}

export function BadgeFiabilite({ fiabilite }: { fiabilite: Fiabilite }) {
  return <Tag ton={TON_FIABILITE[fiabilite]}>{LIBELLES_FIABILITE[fiabilite]}</Tag>;
}

/** Pastille ronde du statut d'un contrôle : icône + libellé lisible par les lecteurs d'écran. */
export function RondStatut({ statut, taille = 26 }: { statut: Statut; taille?: number }) {
  return (
    <span
      className={cx('flex flex-none items-center justify-center rounded-full', CLASSES_STATUT[statut])}
      style={{ width: taille, height: taille }}
    >
      <Trace chemin={ICONE_STATUT[statut]} taille={Math.round(taille * 0.55)} epaisseur={2.4} />
      <span className="sr-only">{LIBELLES_STATUT[statut]}</span>
    </span>
  );
}
