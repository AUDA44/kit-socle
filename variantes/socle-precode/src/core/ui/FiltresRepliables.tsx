import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Icon } from './Icon';
import { motion } from 'framer-motion';
import { useMotionReduite } from './useMotionReduite';

export function FiltresRepliables({
  id,
  actifs = 0,
  children,
  resume,
  initialementOuvert = true,
  simplifie = false,
}: {
  id: string;
  actifs?: number;
  children: ReactNode;
  resume?: ReactNode;
  initialementOuvert?: boolean;
  simplifie?: boolean;
}) {
  const [ouvert, setOuvert] = useState(initialementOuvert);
  const [compact, setCompact] = useState(false);
  const reduit = useMotionReduite();
  return (
    <section className={compact ? 'flex flex-col gap-1' : 'flex flex-col gap-2'} data-masquer-presentation="">
      <div className="flex flex-wrap items-center gap-2">
        {resume}
        <Button
          taille="sm"
          aria-label={
            simplifie
              ? `Filtres${actifs > 0 ? ` ${actifs}` : ''} : ${ouvert ? 'réduire' : 'afficher'}`
              : ouvert
                ? 'Réduire les filtres'
                : 'Afficher les filtres'
          }
          title={ouvert ? 'Réduire les filtres' : 'Afficher les filtres'}
          aria-expanded={ouvert}
          aria-controls={id}
          onClick={() => setOuvert((courant) => !courant)}
          data-testid={`basculer-${id}`}
        >
          <Icon nom="filtre" taille={16} />
          {(!ouvert || simplifie) && 'Filtres'}
          {simplifie && actifs > 0 && (
            <>
              {' '}
              <span className="rounded-full bg-accent-soft px-1.5 text-[11px] text-accent-soft-ink">{actifs}</span>
            </>
          )}
          <motion.span
            className="inline-flex"
            initial={false}
            animate={{ rotate: ouvert ? 180 : 0 }}
            transition={{ duration: reduit ? 0 : 0.24 }}
          >
            <Icon nom="chevron-bas" taille={16} />
          </motion.span>
        </Button>
        {!simplifie && (
          <Button taille="sm" aria-pressed={compact} onClick={() => setCompact((courant) => !courant)} data-testid={`compacter-${id}`}>
            Filtres compacts
          </Button>
        )}
        {!simplifie && (
          <span className="text-[12px] text-muted">
            {actifs} actif{actifs > 1 ? 's' : ''}
          </span>
        )}
      </div>
      <motion.div
        id={id}
        hidden={!ouvert}
        initial={false}
        animate={{ opacity: ouvert ? 1 : 0, y: ouvert ? 0 : -4 }}
        transition={{ duration: reduit ? 0 : 0.2 }}
        className={simplifie ? 'rounded-xl border border-line bg-surface p-3' : compact ? 'filtres-compacts min-w-0' : undefined}
      >
        {children}
      </motion.div>
    </section>
  );
}
