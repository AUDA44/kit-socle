import { validerRapport, type RapportIntegre } from '../domain/rapport';

// Le rapport est écrit par l'outil de livraison : le fichier est absent en développement.
const FICHIERS = import.meta.glob('../data/rapport.genere.json', { eager: true, import: 'default' });

/** Rapport intégré à l'application, ou `null` s'il est absent ou de forme inattendue. */
export function chargerRapport(): RapportIntegre | null {
  const brut = Object.values(FICHIERS)[0];
  return brut === undefined ? null : validerRapport(brut);
}
