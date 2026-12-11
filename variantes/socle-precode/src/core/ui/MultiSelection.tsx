import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

export interface OptionMultiSelection {
  valeur: string;
  libelle: string;
}

export interface MultiSelectionProps {
  libelle: ReactNode;
  options: ReadonlyArray<OptionMultiSelection>;
  valeur: string[];
  onChange: (valeur: string[]) => void;
  aide?: ReactNode;
  erreur?: string | undefined;
  /** Texte accessible du filtre (défaut « Filtrer les options »). */
  libelleFiltre?: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * Choix multiple : puces des valeurs retenues (retrait au clavier : Retour arrière/Suppr.)
 * et liste filtrable de cases à cocher.
 */
export function MultiSelection({
  libelle,
  options,
  valeur,
  onChange,
  aide,
  erreur,
  libelleFiltre = 'Filtrer les options',
  className,
  ...reste
}: MultiSelectionProps) {
  const id = useId();
  const [filtre, setFiltre] = useState('');
  const refFiltre = useRef<HTMLInputElement>(null);
  const idAide = aide ? `${id}-aide` : undefined;
  const idErreur = erreur ? `${id}-erreur` : undefined;
  const decrit = [idErreur, idAide].filter(Boolean).join(' ') || undefined;

  const libelleDe = (v: string) => options.find((o) => o.valeur === v)?.libelle ?? v;
  const visibles = options.filter((o) => o.libelle.toLowerCase().includes(filtre.trim().toLowerCase()));

  const basculer = (v: string) => onChange(valeur.includes(v) ? valeur.filter((x) => x !== v) : [...valeur, v]);
  const retirer = (v: string) => {
    onChange(valeur.filter((x) => x !== v));
    refFiltre.current?.focus();
  };

  const surToucheFiltre = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && filtre === '' && valeur.length > 0) {
      e.preventDefault();
      onChange(valeur.slice(0, -1));
    }
  };
  const surTouchePuce = (e: KeyboardEvent<HTMLButtonElement>, v: string) => {
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      retirer(v);
    }
  };

  return (
    <div
      role="group"
      aria-labelledby={`${id}-libelle`}
      aria-describedby={decrit}
      data-testid={reste['data-testid']}
      className={cx('flex flex-col gap-1.5', className)}
    >
      <span id={`${id}-libelle`} className="text-[13px] font-medium">
        {libelle}
      </span>
      <div
        className={cx(
          'flex flex-col gap-2 rounded-[10px] border bg-surface p-2.5',
          'focus-within:border-focus focus-within:outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus',
          erreur ? 'border-danger' : 'border-line-input',
        )}
      >
        {valeur.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Valeurs choisies" data-testid="multi-puces">
            {valeur.map((v) => (
              <li key={v}>
                <button
                  type="button"
                  aria-label={`Retirer ${libelleDe(v)}`}
                  onClick={() => retirer(v)}
                  onKeyDown={(e) => surTouchePuce(e, v)}
                  className="inline-flex min-h-6 items-center gap-1 rounded-full border border-accent-soft-line bg-accent-soft px-2.5 text-[13px] text-accent-soft-ink hover:bg-surface-hover"
                >
                  {libelleDe(v)}
                  <Icon nom="fermer" taille={12} epaisseur={2.2} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={refFiltre}
          type="text"
          value={filtre}
          onChange={(e) => setFiltre(e.target.value)}
          onKeyDown={surToucheFiltre}
          aria-label={libelleFiltre}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={decrit}
          placeholder="Filtrer…"
          className="min-h-8 rounded-lg bg-transparent px-1 text-[14px] text-ink placeholder:text-muted focus:outline-none"
        />
        <ul className="flex max-h-44 flex-col overflow-y-auto" data-testid="multi-liste">
          {visibles.map((o) => (
            <li key={o.valeur}>
              <label className="flex min-h-8 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-[14px] text-ink hover:bg-surface-hover">
                <input
                  type="checkbox"
                  checked={valeur.includes(o.valeur)}
                  onChange={() => basculer(o.valeur)}
                  className="h-4 w-4 flex-none accent-accent"
                />
                {o.libelle}
              </label>
            </li>
          ))}
          {visibles.length === 0 && <li className="px-1.5 py-1 text-[13px] text-muted">Aucun résultat.</li>}
        </ul>
      </div>
      {erreur && (
        <span id={idErreur} className="text-[12px] text-danger">
          {erreur}
        </span>
      )}
      {aide && (
        <span id={idAide} className="text-[12px] text-muted">
          {aide}
        </span>
      )}
    </div>
  );
}
