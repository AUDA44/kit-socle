import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { useMotionReduite } from './useMotionReduite';

const COULEURS = { attendu: 'var(--st-jalon)', franchi: 'var(--st-termine)', depasse: 'var(--st-retard)' };
const LIBELLES = { attendu: 'Jalon attendu', franchi: 'Jalon franchi', depasse: 'Jalon dépassé' };

export function RepereJalon({ etat, animerEntree = false }: { etat: keyof typeof COULEURS; animerEntree?: boolean }) {
  const reduit = useMotionReduite();
  return (
    <motion.span
      className="inline-flex shrink-0 rounded-sm"
      role="img"
      aria-label={LIBELLES[etat]}
      data-etat-jalon={etat}
      initial={!reduit && animerEntree ? { scale: 0.6, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={reduit ? undefined : { scale: 1.15 }}
      transition={{ duration: reduit ? 0 : 0.3 }}
      style={{ color: COULEURS[etat], filter: `drop-shadow(0 0 3px color-mix(in srgb, ${COULEURS[etat]} 35%, transparent))` }}
    >
      <Icon nom="jalon" taille={14} />
    </motion.span>
  );
}
