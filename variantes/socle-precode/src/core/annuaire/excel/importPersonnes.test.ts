import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import personnesDemo from '@/demo/personnes.json';
import type { Personne } from '../domain/types';
import { importerPersonnes } from './importPersonnes';

const existantes = personnesDemo as Personne[];
describe('identités de l’annuaire importé', () => {
  it('conserve les noms canoniques et les identifiants pour les variantes inversées', () => {
    const connue = existantes[0]!;
    const classeur = new ExcelJS.Workbook();
    const personnes = classeur.addWorksheet('Personnes');
    personnes.addRows([
      ['Prénom', 'Nom'],
      [connue.nom.toUpperCase(), connue.prenom.toLowerCase()],
    ]);
    const resultat = importerPersonnes(personnes, { existantes });
    expect(resultat.personnes).toHaveLength(1);
    expect(resultat.personnes[0]).toMatchObject({ id: connue.id, prenom: connue.prenom, nom: connue.nom });
    expect(resultat.personnes[0]?.alias).toContain(`${connue.nom.toUpperCase()} ${connue.prenom.toLowerCase()}`);
  });
  it('demande un arbitrage pour deux homonymes et ne remplace aucun compte', () => {
    const connue = existantes[0]!;
    const feuille = new ExcelJS.Workbook().addWorksheet('Personnes');
    feuille.addRows([
      ['Prénom', 'Nom'],
      [connue.prenom, connue.nom],
    ]);
    const resultat = importerPersonnes(feuille, { existantes: [connue, { ...connue, id: 'p_homonyme', email: 'autre@exemple.fr' }] });
    expect(resultat.personnes).toEqual([]);
    expect(resultat.controles[0]?.action).toBe('arbitrer-identite');
  });
});
