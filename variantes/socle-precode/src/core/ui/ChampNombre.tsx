import { forwardRef, useEffect, useState, type KeyboardEvent } from 'react';
import { Champ, type ChampProps } from './Champ';

export interface ChampNombreProps extends Omit<
  ChampProps,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step' | 'inputMode'
> {
  /** Valeur courante ; `null` = champ vide. */
  valeur: number | null;
  onChange: (valeur: number | null) => void;
  min?: number;
  max?: number;
  /** Pas des flèches haut et bas du clavier (1 par défaut). */
  pas?: number;
}

/** Nombre affiché à la française : virgule décimale (`12,5`), sans séparateur de milliers (le champ reste éditable tel quel). */
export function nombreVersTexte(valeur: number | null): string {
  return valeur === null ? '' : String(valeur).replace('.', ',');
}

/**
 * Texte saisi → nombre : virgule ou point décimal, espaces ignorés, insécables compris (`1 250,5`, `1250.5`) ; `null` si vide ; `NaN` si ce n'est pas
 * un nombre.
 */
export function texteVersNombre(texte: string): number | null {
  const t = texte.replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : Number.NaN;
}

function valeurDe(texte: string): number | null {
  const n = texteVersNombre(texte);
  return n === null || Number.isNaN(n) ? null : n;
}

/** Message d'erreur de plage (vide si la valeur est valide). */
function messagePlage(texte: string, min?: number, max?: number): string | undefined {
  const n = texteVersNombre(texte);
  if (n === null) return undefined;
  if (Number.isNaN(n)) return 'Saisissez un nombre valide.';
  if (min !== undefined && n < min) return `La valeur doit être supérieure ou égale à ${nombreVersTexte(min)}.`;
  if (max !== undefined && n > max) return `La valeur doit être inférieure ou égale à ${nombreVersTexte(max)}.`;
  return undefined;
}

/**
 * Champ numérique : saisie à la française (virgule décimale, quelle que soit la langue du navigateur ; le point est accepté),
 * clavier décimal sur tablette, flèches haut et bas pour ajouter ou retirer un pas, validation min/max au fil de la saisie,
 * erreur sous le champ. Champ texte (pas `type="number"`, dont l'affichage suit la langue du navigateur et non `lang="fr"`).
 */
export const ChampNombre = forwardRef<HTMLInputElement, ChampNombreProps>(function ChampNombre(
  { valeur, onChange, min, max, pas, erreur, onKeyDown, ...reste },
  ref,
) {
  const [texte, setTexte] = useState(nombreVersTexte(valeur));
  useEffect(() => {
    // Resynchronise si la valeur change depuis l'extérieur (une saisie invalide, qui vaut `null`, reste affichée).
    setTexte((t) => (valeurDe(t) === valeur ? t : nombreVersTexte(valeur)));
  }, [valeur]);

  function saisir(t: string) {
    setTexte(t);
    onChange(valeurDe(t));
  }

  function surTouche(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const pasEffectif = pas ?? 1;
    const actuel = texteVersNombre(texte);
    const depart = actuel === null || Number.isNaN(actuel) ? (min ?? 0) : actuel;
    let n = Number((depart + (e.key === 'ArrowUp' ? pasEffectif : -pasEffectif)).toFixed(10));
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    saisir(nombreVersTexte(n));
  }

  return (
    <Champ
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={texte}
      erreur={erreur ?? messagePlage(texte, min, max)}
      onChange={(e) => saisir(e.target.value)}
      onKeyDown={surTouche}
      {...reste}
    />
  );
});
