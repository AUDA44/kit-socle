/**
 * Thème commun des graphiques : palette catégorielle, styles d'axes, de grille et formats français.
 * Toutes les couleurs sont des variables CSS du thème (clair / sombre) : aucune couleur en dur.
 */

/** Palette catégorielle de 8 couleurs (accent du thème, palette d'avatars, puis deux nuances dérivées). */
export const PALETTE: readonly string[] = [
  'var(--accent)',
  'var(--av-2)',
  'var(--av-3)',
  'var(--av-4)',
  'var(--av-5)',
  'var(--av-6)',
  'color-mix(in srgb, var(--accent) 55%, var(--ink))',
  'color-mix(in srgb, var(--av-2) 50%, var(--surface))',
];

/** Couleur du rang `indice` (la palette boucle au-delà de 8). */
export function couleurSerie(indice: number): string {
  return PALETTE[((indice % PALETTE.length) + PALETTE.length) % PALETTE.length] ?? PALETTE[0]!;
}

/** Couleurs d'état fixes pour les seuils (rouge, ambre, vert). */
export const COULEURS_ETAT = {
  critique: 'var(--st-retard)',
  attention: 'var(--st-jalon)',
  ok: 'var(--st-termine)',
} as const;

export const STYLE_AXE = {
  tick: { fill: 'var(--muted)', fontSize: 12 },
  tickLine: false as const,
  axisLine: { stroke: 'var(--line)' },
};

export const STYLE_GRILLE = {
  stroke: 'var(--line-soft)',
  strokeDasharray: '3 3',
};

export const STYLE_CURSEUR = { stroke: 'var(--line-strong)', fill: 'var(--surface-hover)', fillOpacity: 0.6 };

/** Classes de l'info-bulle (surface, bord et ombre du thème). */
export const CLASSES_INFOBULLE = 'min-w-[140px] rounded-ctl border border-line bg-surface px-3 py-2 text-[12px] text-ink shadow-pop';

export const MARGES_GRAPHIQUE = { top: 8, right: 12, bottom: 0, left: 0 };

/** Nombre au format français (espace insécable en séparateur de milliers). */
export function formaterNombre(valeur: number | string | null | undefined, unite?: string): string {
  if (valeur === null || valeur === undefined || valeur === '') return '—';
  const n = typeof valeur === 'number' ? valeur : Number(valeur);
  if (!Number.isFinite(n)) return String(valeur);
  const texte = n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  return unite ? `${texte}\u00a0${unite}` : texte;
}

/** Nombre abrégé pour les graduations (1,2 k ; 3 M). */
export function formaterCompact(valeur: number): string {
  return valeur.toLocaleString('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
}

/** Pourcentage français d'une part (0–100). */
export function formaterPourcentage(valeur: number): string {
  return `${valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0%`;
}
