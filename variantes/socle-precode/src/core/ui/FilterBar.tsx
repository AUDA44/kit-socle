import type { ReactNode } from 'react';
import { ChampDateCompact } from './ChampDate';
import { cx } from './cx';
import { Icon } from './Icon';

export interface FilterBarProps {
  /** Puces de filtre (Chip). */
  children: ReactNode;
  /** Champ de recherche intégré à la barre. */
  recherche?: { valeur: string; onChange: (v: string) => void; placeholder?: string };
  /** Bornes inclusives de la période affichée. */
  periode?: {
    debut: string;
    fin: string;
    onChange: (debut: string, fin: string) => void;
    /** Nom de la période, visible et lu par les lecteurs d'écran (défaut : « Période de création »). */
    libelle?: string;
  };
  /** Réinitialisation de tous les critères de la vue. */
  reinitialiser?: { nombre: number; onClick: () => void };
  /** Contenu aligné à droite (aide, vues enregistrées). */
  droite?: ReactNode;
  className?: string;
}

/** Barre de filtres commune ; masquée en mode présentation. */
export function FilterBar({ children, recherche, periode, reinitialiser, droite, className }: FilterBarProps) {
  return (
    <div role="toolbar" aria-label="Filtres" data-masquer-presentation="" className={cx('flex flex-wrap items-center gap-2', className)}>
      {children}
      {recherche && (
        <label className="flex min-h-9 flex-[0_1_240px] items-center gap-2 rounded-full border border-line-strong bg-surface px-3 text-muted">
          <Icon nom="recherche" taille={14} epaisseur={2} />
          <span className="sr-only">Filtrer</span>
          <input
            type="search"
            value={recherche.valeur}
            onChange={(e) => recherche.onChange(e.target.value)}
            placeholder={recherche.placeholder ?? 'Filtrer…'}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted"
          />
        </label>
      )}
      {periode && (
        <fieldset className="flex min-h-9 flex-wrap items-center gap-2 rounded-full border border-line-strong bg-surface px-3 text-[12px] text-muted focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
          <legend className="sr-only">{periode.libelle ?? 'Période de création'}</legend>
          {periode.libelle && (
            <span aria-hidden="true" className="text-ink-3">
              {periode.libelle}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true">Du</span>
            <ChampDateCompact aria-label="Date de début" valeur={periode.debut} onChange={(v) => periode.onChange(v, periode.fin)} />
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true">au</span>
            <ChampDateCompact aria-label="Date de fin" valeur={periode.fin} onChange={(v) => periode.onChange(periode.debut, v)} />
          </span>
        </fieldset>
      )}
      {reinitialiser && reinitialiser.nombre > 0 && (
        <button
          type="button"
          onClick={reinitialiser.onClick}
          className="inline-flex min-h-9 items-center rounded-full px-3 text-[13px] font-medium text-link hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          data-testid="reinitialiser-filtres"
        >
          Réinitialiser ({reinitialiser.nombre})
        </button>
      )}
      {droite && <div className="ml-auto flex items-center gap-2 text-[12px] text-muted">{droite}</div>}
    </div>
  );
}

/** Séparateur vertical entre groupes de puces. */
export function SeparateurFiltres() {
  return <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-line-strong" />;
}

export interface FiltreListeProps<V extends string> {
  /** Libellé visible devant la valeur (« Secteur »). */
  libelle: string;
  valeur: V | '';
  options: ReadonlyArray<{ valeur: V; libelle: string }>;
  onChange: (valeur: V | '') => void;
  /** Libellé de l'option « tous » (valeur `''`). */
  tous?: string;
  'data-testid'?: string;
}

/** Filtre à liste de choix, au format des puces de la barre de filtres (libellé visible, sélection native accessible). */
export function FiltreListe<V extends string>({ libelle, valeur, options, onChange, tous = 'Tous', ...reste }: FiltreListeProps<V>) {
  const actif = valeur !== '';
  return (
    <label
      className={cx(
        'relative inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border pl-3.5 pr-8 text-[13px] transition-colors duration-150',
        'focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus',
        actif
          ? 'border-accent-soft-line bg-accent-soft font-medium text-accent-soft-ink'
          : 'border-line-strong bg-surface text-ink-3 hover:bg-surface-hover',
      )}
    >
      <span>{libelle}</span>
      <select
        value={valeur}
        onChange={(e) => onChange(e.target.value as V | '')}
        className="max-w-[14rem] cursor-pointer appearance-none bg-transparent text-inherit outline-none [&>option]:bg-surface [&>option]:text-ink"
        data-testid={reste['data-testid']}
      >
        <option value="">{tous}</option>
        {options.map((o) => (
          <option key={o.valeur} value={o.valeur}>
            {o.libelle}
          </option>
        ))}
      </select>
      <Icon nom="chevron-bas" taille={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-70" />
    </label>
  );
}
