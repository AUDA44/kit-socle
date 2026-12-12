import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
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
  /** Description de la mini-courbe pour les lecteurs d'écran (défaut : « Évolution de <libellé> »). */
  libelleSerie?: string;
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
  libelleSerie,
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
  // Longueur de la valeur finale (pas de celle du compteur animé) : la taille ne varie pas pendant l'animation.
  const caracteres = typeof valeur === 'string' || typeof valeur === 'number' ? Math.max(4, String(valeur).length) : 8;
  const contenu = (
    <>
      {/* v24.2 : libellé qui passe à la ligne (coupure de mot en dernier recours) plutôt que de sortir de la carte. */}
      <span className="min-w-0 text-[13px] text-ink-3 [overflow-wrap:anywhere]">{libelle}</span>
      {/* Valeur insécable (« 300 000 € » ne se coupe jamais) : 32 px tant qu'elle tient dans la carte, plus petite seulement
          si sa longueur l'exige (largeur de la carte en unités cqi divisée par le nombre de caractères, 16 px au moins). Le
          complément et la tendance passent à la ligne. */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 [container-type:inline-size]">
        <span
          className="min-w-0 max-w-full whitespace-nowrap text-[clamp(16px,calc(100cqi/(var(--kpi-car)*0.62)),32px)] font-semibold tabular-nums tracking-[-0.02em]"
          style={{ '--kpi-car': caracteres } as CSSProperties}
          data-kpi-valeur=""
        >
          {affichee}
        </span>
        {complement && <span className="min-w-0 text-ink-3 [overflow-wrap:anywhere]">{complement}</span>}
        {tendance && (
          <Tag ton={tendance.ton} className="ml-auto max-w-full !whitespace-normal [overflow-wrap:anywhere]">
            {tendance.texte}
          </Tag>
        )}
      </div>
      {serie && serie.length > 0 && (
        <Sparkline
          valeurs={serie}
          libelle={libelleSerie ?? `Évolution de ${libelle}`}
          largeur={120}
          hauteur={32}
          className="mt-0.5 w-full max-w-[160px]"
        />
      )}
      {children && !detailsInteractifs && <div className="min-w-0 text-[13px] [overflow-wrap:anywhere]">{children}</div>}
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
        <div className="min-w-0 text-[13px] [overflow-wrap:anywhere]">{children}</div>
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
