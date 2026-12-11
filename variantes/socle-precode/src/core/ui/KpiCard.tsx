import { useEffect, useState, type ReactNode } from 'react';
import { classesCarte, delaiCascade } from './Card';
import { cx } from './cx';
import { Sparkline } from './graphiques/Sparkline';
import { Tag, type TonTag } from './Tag';
import { useMotionReduite } from './useMotionReduite';

const DUREE_COMPTEUR_MS = 700;

/** Valeur affichée qui monte de 0 à `cible` (sans animation en mouvement réduit ; la valeur finale est exacte). */
function useCompteur(cible: number | null, reduit: boolean): number | null {
  const [courant, setCourant] = useState<number>(0);
  const anime = cible !== null && !reduit && typeof requestAnimationFrame !== 'undefined';
  useEffect(() => {
    if (!anime || cible === null) return;
    let image = 0;
    const debut = performance.now();
    const pas = (maintenant: number) => {
      const t = Math.min(1, (maintenant - debut) / DUREE_COMPTEUR_MS);
      setCourant(t >= 1 ? cible : cible * (1 - Math.pow(1 - t, 3)));
      if (t < 1) image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [anime, cible]);
  return anime ? courant : cible;
}

export interface KpiCardProps {
  libelle: string;
  valeur: ReactNode;
  /** Complément affiché après la valeur (ex. « / 63 »). */
  complement?: ReactNode;
  tendance?: { texte: string; ton: TonTag };
  /** Évolution récente de l'indicateur : affiche une mini-courbe sous la valeur. */
  serie?: number[];
  /** Lien vers la liste filtrée correspondante. */
  href?: string;
  /** Les liens secondaires restent hors du lien principal (pas de liens imbriqués). */
  detailsInteractifs?: boolean;
  ordre?: number;
  children?: ReactNode;
  'data-testid'?: string;
}

/** Carte indicateur : libellé, valeur, tendance, détail ; cliquable si `href`. */
export function KpiCard({
  libelle,
  valeur,
  complement,
  tendance,
  serie,
  href,
  detailsInteractifs = false,
  ordre,
  children,
  ...reste
}: KpiCardProps) {
  const reduit = useMotionReduite();
  const numerique = typeof valeur === 'number' && Number.isFinite(valeur) ? valeur : null;
  const compteur = useCompteur(numerique, reduit);
  const decimales = numerique !== null && !Number.isInteger(numerique) ? Math.min(2, (String(numerique).split('.')[1] ?? '').length) : 0;
  const affichee = numerique !== null && compteur !== null && compteur !== numerique ? compteur.toFixed(decimales) : valeur;
  const contenu = (
    <>
      <span className="text-[13px] text-ink-3">{libelle}</span>
      {/* v24.1 : sur un écran étroit, la valeur réduit sa taille et passe à la ligne au lieu de déborder sur la carte voisine. */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="min-w-0 text-[clamp(24px,7vw,32px)] font-semibold tabular-nums tracking-[-0.02em] [overflow-wrap:anywhere]">
          {affichee}
        </span>
        {complement && <span className="text-ink-3">{complement}</span>}
        {tendance && (
          <Tag ton={tendance.ton} className="ml-auto">
            {tendance.texte}
          </Tag>
        )}
      </div>
      {serie && serie.length > 0 && (
        <Sparkline valeurs={serie} libelle={`Évolution de ${libelle}`} largeur={120} hauteur={32} className="mt-0.5 w-full max-w-[160px]" />
      )}
      {children && !detailsInteractifs && <div className="text-[13px]">{children}</div>}
    </>
  );
  const classes = cx(classesCarte(), 'flex min-w-0 flex-col gap-1.5');
  const style = delaiCascade(ordre);
  if (href && detailsInteractifs) {
    return (
      <div className={classes} style={style} data-surface="carte" data-testid={reste['data-testid']}>
        <a
          href={href}
          className="flex flex-col gap-1.5 rounded-ctl text-inherit no-underline hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          {contenu}
        </a>
        <div className="text-[13px]">{children}</div>
      </div>
    );
  }
  if (href) {
    return (
      <a
        href={href}
        className={cx(classes, 'text-inherit no-underline transition-shadow hover:shadow-pop')}
        style={style}
        data-surface="carte"
        data-testid={reste['data-testid']}
      >
        {contenu}
      </a>
    );
  }
  return (
    <div className={classes} style={style} data-surface="carte" data-testid={reste['data-testid']}>
      {contenu}
    </div>
  );
}
