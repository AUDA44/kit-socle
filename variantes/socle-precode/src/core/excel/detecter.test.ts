// @vitest-environment node
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { appliquerCorrespondances, detecterEntetes } from './detecter';

const ALIAS = { nature: ['nature'], dateCreation: ['date de creation'], ref: ['ref', 'reference'] };

describe('détection des en-têtes', () => {
  it('trouve la ligne d’en-tête sous un titre, sans tenir compte des accents ni de la casse', () => {
    const feuille = new ExcelJS.Workbook().addWorksheet('Contrats');
    feuille.addRow(['Suivi des contrats']);
    feuille.addRow(['Référence', 'NATURE', 'Date de création', 'Libre']);
    feuille.addRow(['CTR-001', 'Achat', '2026-10-01', '']);
    const detection = detecterEntetes(feuille, ['ref', 'nature'], ALIAS);
    expect(detection.ligne).toBe(2);
    expect(Object.fromEntries(detection.colonnes)).toEqual({ ref: 1, nature: 2, dateCreation: 3 });
    expect(detection.inconnues).toEqual(['Libre']);
    expect(detection.manquantes).toEqual([]);
  });
});

describe('correspondances de colonnes', () => {
  it('permet de remapper, ignorer et rétablir une colonne obligatoire', () => {
    const classeur = new ExcelJS.Workbook();
    const feuille = classeur.addWorksheet('Suivi');
    feuille.addRow(['ID ticket', 'Libellé libre', 'Nature']);
    feuille.addRow(['ANO-001', 'Erreur de calcul', 'Anomalie']);
    const detection = detecterEntetes(feuille, ['nature', 'dateCreation'], ALIAS);
    const remappee = appliquerCorrespondances(feuille, detection, ['nature', 'dateCreation'], {
      nature: 3,
      dateCreation: 2,
    });

    expect(remappee.manquantes).toEqual([]);
    expect(remappee.colonnes.get('nature')).toBe(3);
    expect(remappee.colonnes.get('dateCreation')).toBe(2);

    const ignoree = appliquerCorrespondances(feuille, remappee, ['nature', 'dateCreation'], { dateCreation: null });
    expect(ignoree.manquantes).toEqual(['dateCreation']);
  });
});
