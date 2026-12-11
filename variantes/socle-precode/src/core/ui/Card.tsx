import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** Élément rendu (section pour un bloc titré, div par défaut). */
  as?: 'div' | 'section' | 'article';
  /** Position dans la cascade d'apparition (décalage de 40 ms par rang). */
  ordre?: number;
  sansMarge?: boolean;
  children: ReactNode;
}

/** Style commun des cartes (fond surface, bord, rayon 16 px, apparition en cascade). */
export function classesCarte(sansMarge = false): string {
  return cx('rounded-card border border-line bg-surface text-ink animate-rise', !sansMarge && 'p-5');
}

export function delaiCascade(ordre: number | undefined, style?: CSSProperties): CSSProperties | undefined {
  if (ordre === undefined) return style;
  return { animationDelay: `${ordre * 40}ms`, ...style };
}

export function Card({ as: Balise = 'div', ordre, sansMarge = false, className, style, children, ...reste }: CardProps) {
  return (
    <Balise className={cx(classesCarte(sansMarge), className)} style={delaiCascade(ordre, style)} data-surface="carte" {...reste}>
      {children}
    </Balise>
  );
}

export interface CardTitleProps {
  titre: ReactNode;
  /** Contenu aligné à droite (compteur, lien). */
  droite?: ReactNode;
  niveau?: 2 | 3;
}

/** En-tête de bloc : titre 15/600 et complément à droite. */
export function CardTitle({ titre, droite, niveau = 2 }: CardTitleProps) {
  const Titre = niveau === 2 ? 'h2' : 'h3';
  return (
    <div className="flex items-center gap-2.5">
      <Titre className="m-0 text-[15px] font-semibold">{titre}</Titre>
      {droite && <div className="ml-auto flex items-center gap-2 text-[13px] text-muted">{droite}</div>}
    </div>
  );
}
