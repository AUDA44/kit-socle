// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { lireClasseur } from './lireClasseur';
import { creerCsvVue, creerXlsxVue, type TableauExportVue } from './exportVue';

const tableau: TableauExportVue = {
  nomOnglet: 'Tickets',
  entetes: ['Référence', 'Titre', 'Avancement', 'Date'],
  lignes: [['ANO-001', 'Prime; "règle"\nspéciale', 0.75, new Date('2026-10-23T00:00:00Z')]],
};

describe('exports de vues Excel et CSV', () => {
  it('génère un CSV UTF-8 avec BOM, séparateur point-virgule et échappement correct', () => {
    expect(creerCsvVue(tableau)).toBe('\uFEFFRéférence;Titre;Avancement;Date\r\nANO-001;"Prime; ""règle""\nspéciale";0,75;23/10/2026');
  });

  it('génère un classeur relisible avec les en-têtes et toutes les lignes', async () => {
    const classeur = await lireClasseur(new Uint8Array(await creerXlsxVue(tableau)));
    const feuille = classeur.getWorksheet('Tickets');

    expect(feuille?.getRow(1).values).toEqual([undefined, ...tableau.entetes]);
    expect(feuille?.getRow(2).values).toEqual([undefined, ...tableau.lignes[0]!]);
    expect(feuille?.getRow(1).font.bold).toBe(true);
    const vue = feuille?.views[0];
    expect(vue && 'ySplit' in vue ? vue.ySplit : undefined).toBe(1);
  });

  it('refuse les lignes de largeur incorrecte et les nombres non finis', () => {
    expect(() => creerCsvVue({ ...tableau, lignes: [['ANO-001']] })).toThrow('nombre de colonnes est incorrect');
    expect(() => creerCsvVue({ ...tableau, lignes: [['ANO-001', 'Titre', Number.NaN, null]] })).toThrow('nombre invalide');
  });
});
