/**
 * Formats d'affichage communs aux écrans métier : montants `12 500 €` (centimes entiers en entrée),
 * dates `22/11/2026`. Espaces insécables du français conservés (U+202F entre milliers, U+00A0 avant l'unité).
 * Pour les axes et pourcentages des graphiques : `formaterPourcentage` de `@core/ui/graphiques`.
 */

const EUROS_ENTIERS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const EUROS_CENTIMES = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });

/** Montant en centimes → `12 500 €` (centimes affichés seulement s'il y en a : `8 500,50 €`). */
export function formaterEuros(centimes: number | null | undefined): string {
  if (centimes === null || centimes === undefined || !Number.isFinite(centimes)) return '—';
  return (Number.isInteger(centimes) && centimes % 100 === 0 ? EUROS_ENTIERS : EUROS_CENTIMES).format(centimes / 100);
}

/** Date `AAAA-MM-JJ` → `22/11/2026` ; valeur absente → `—`, illisible → telle quelle. */
export function formaterDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Pourcentage entier → `25 %`. */
export function formaterPourcent(valeur: number | null | undefined): string {
  if (valeur === null || valeur === undefined || !Number.isFinite(valeur)) return '—';
  return `${valeur}\u00a0%`;
}
