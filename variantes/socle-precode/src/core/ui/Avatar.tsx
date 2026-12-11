import { cx } from './cx';

const COULEURS = ['bg-av-1', 'bg-av-2', 'bg-av-3', 'bg-av-4', 'bg-av-5', 'bg-av-6'] as const;

/** Initiales d'un nom (« Jeanne Martin » → « JM », « Hugo M. » → « HM »). */
export function initiales(nom: string): string {
  const mots = nom
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/[\s'-]+/)
    .filter((m) => m.length > 0);
  if (mots.length === 0) return '?';
  const premiere = mots[0]?.charAt(0) ?? '';
  const derniere = mots.length > 1 ? (mots[mots.length - 1]?.charAt(0) ?? '') : (mots[0]?.charAt(1) ?? '');
  return (premiere + derniere).toUpperCase();
}

/** Couleur stable dérivée du nom (même personne → même couleur sur tous les écrans). */
export function couleurAvatar(nom: string): (typeof COULEURS)[number] {
  let h = 0;
  for (let i = 0; i < nom.length; i++) h = (h * 31 + nom.charCodeAt(i)) >>> 0;
  return COULEURS[h % COULEURS.length] ?? COULEURS[0];
}

export interface AvatarProps {
  nom: string;
  taille?: number;
  /** Classe de couleur de fond imposée (sinon dérivée du nom). */
  couleur?: string;
  /** Classe de bordure (ex. `border-side` sur le menu sombre). */
  bordure?: string;
  className?: string;
}

export function Avatar({ nom, taille = 28, couleur, bordure = 'border-surface', className }: AvatarProps) {
  return (
    <span
      role="img"
      aria-label={nom}
      title={nom}
      className={cx(
        'inline-flex flex-none select-none items-center justify-center rounded-full border-2 font-semibold',
        couleur === 'bg-accent' ? 'text-accent-ink' : 'text-av-ink',
        couleur ?? couleurAvatar(nom),
        bordure,
        className,
      )}
      style={{ width: taille, height: taille, fontSize: Math.round(taille * 0.4) }}
    >
      {initiales(nom)}
    </span>
  );
}

export interface AvatarStackProps {
  noms: readonly string[];
  max?: number;
  taille?: number;
}

/** Pile d'avatars qui se chevauchent, avec « +n » au-delà de `max`. */
export function AvatarStack({ noms, max = 4, taille = 28 }: AvatarStackProps) {
  const visibles = noms.slice(0, max);
  const reste = noms.length - visibles.length;
  return (
    <span className="inline-flex items-center" aria-label={noms.join(', ')} role="group">
      {visibles.map((n, i) => (
        <Avatar key={`${n}-${i}`} nom={n} taille={taille} className={i > 0 ? '-ml-2' : undefined} />
      ))}
      {reste > 0 && (
        <span
          className="-ml-2 inline-flex items-center justify-center rounded-full border-2 border-surface bg-neutral-bg text-neutral font-semibold"
          style={{ width: taille, height: taille, fontSize: Math.round(taille * 0.38) }}
          aria-hidden="true"
        >
          +{reste}
        </span>
      )}
    </span>
  );
}
