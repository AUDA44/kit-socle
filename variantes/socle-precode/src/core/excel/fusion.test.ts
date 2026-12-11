import { describe, expect, it } from 'vitest';
import { fusionnerParCle } from './fusion';

describe('fusionnerParCle', () => {
  type Enregistrement = { ref: string; titre: string; statut: string; commentaireEquipe?: string };
  const base: Enregistrement = { ref: 'ANO-001', titre: 'Ancien', statut: 'Nouveau' };
  const precedent: Record<string, unknown> = { 'ANO-001': base };

  it('un réimport inchangé ne modifie rien', () => {
    const actuel: Enregistrement[] = [{ ...base, commentaireEquipe: 'interne' }];
    const r = fusionnerParCle([base], actuel, precedent, 'ref');
    expect(r).toMatchObject({ crees: 0, misAJour: 0, inchanges: 1, conflits: [] });
    expect(r.records[0]?.commentaireEquipe).toBe('interne');
  });

  it('ne met à jour que le champ changé dans Excel', () => {
    const entrant = { ...base, titre: 'Nouveau titre' };
    const actuel: Enregistrement[] = [{ ...base, commentaireEquipe: 'interne' }];
    const r = fusionnerParCle([entrant], actuel, precedent, 'ref');
    expect(r).toMatchObject({ misAJour: 1, conflits: [] });
    expect(r.records[0]).toMatchObject({ titre: 'Nouveau titre', commentaireEquipe: 'interne' });
  });

  it('signale un conflit si l’application et Excel changent le même champ', () => {
    const entrant = { ...base, titre: 'Excel' };
    const actuel: Enregistrement[] = [{ ...base, titre: 'Application' }];
    const r = fusionnerParCle([entrant], actuel, precedent, 'ref');
    expect(r.conflits).toMatchObject([{ cle: 'ANO-001', champ: 'titre', valeurExcel: 'Excel', valeurApplication: 'Application' }]);
    expect(r.records[0]?.titre).toBe('Application');
  });

  it('applique le choix utilisateur et prend en charge ajouter/remplacer', () => {
    const entrant = { ...base, titre: 'Excel' };
    const actuel: Enregistrement[] = [{ ...base, titre: 'Application' }];
    const prendExcel = fusionnerParCle([entrant], actuel, precedent, 'ref', 'fusionner', { 'ANO-001.titre': 'excel' });
    expect(prendExcel.conflits).toHaveLength(0);
    expect(prendExcel.records[0]?.titre).toBe('Excel');
    expect(prendExcel.misAJour).toBe(1);
    const gardeApplication = fusionnerParCle([entrant], actuel, precedent, 'ref', 'fusionner', { 'ANO-001.titre': 'application' });
    expect(gardeApplication.records[0]?.titre).toBe('Application');
    expect(gardeApplication.misAJour).toBe(0);
    const ajoute = fusionnerParCle([entrant], actuel, precedent, 'ref', 'ajouter');
    expect(ajoute.records[0]?.titre).toBe('Application');
    const remplacementTotal = fusionnerParCle([entrant], actuel, precedent, 'ref', 'remplacer');
    expect(remplacementTotal.records).toEqual([entrant]);
  });
});
