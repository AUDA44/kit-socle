import { expect, it } from 'vitest';
import { chargerRapport } from './charger';

it('renvoie null ou un rapport valide selon la présence du fichier généré', () => {
  const r = chargerRapport();
  if (r !== null) expect(r.format).toBe(1);
  else expect(r).toBeNull();
});
