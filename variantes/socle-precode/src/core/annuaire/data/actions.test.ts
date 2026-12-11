import '@/testRegistre';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import { Depot } from '@core/storage/repository';
import { HUGO } from '@core/storage/testOutils';
import './schema';
import { creerPersonnesImportees } from './actions';

describe('création de personnes depuis l’import utilisateur', () => {
  let depot: Depot;

  beforeEach(() => {
    depot = new Depot({ adapter: new MemoryAdapter(), dossierProjet: 'projets/DEMO-2026', identite: HUGO });
  });

  it('crée une personne liée et reprend sans créer de doublon', async () => {
    const intention = {
      cle: 'DEMO-2026:2',
      id: 'p_import001',
      prenom: 'Léa',
      nom: 'Martin',
      email: 'lea.martin@exemple.fr',
      distincte: false,
    };
    const premiere = await creerPersonnesImportees(depot, [intention]);
    expect(premiere.nombreCree).toBe(1);
    expect(premiere.personnesParCle['DEMO-2026:2']).toBe('p_import001');

    const reprise = await creerPersonnesImportees(depot, [{ ...intention, id: 'p_import002' }]);
    expect(reprise.nombreCree).toBe(0);
    expect(reprise.personnesParCle['DEMO-2026:2']).toBe('p_import001');
    expect((await depot.load('personnes')).records).toHaveLength(1);
  });

  it('refuse de lier une adresse déjà attribuée à un autre nom', async () => {
    await creerPersonnesImportees(depot, [
      {
        cle: 'DEMO-2026:2',
        id: 'p_import001',
        prenom: 'Léa',
        nom: 'Martin',
        email: 'lea.martin@exemple.fr',
        distincte: false,
      },
    ]);
    await expect(
      creerPersonnesImportees(depot, [
        {
          cle: 'DEMO-2026:3',
          id: 'p_import002',
          prenom: 'Anne',
          nom: 'Dubois',
          email: 'lea.martin@exemple.fr',
          distincte: true,
        },
      ]),
    ).rejects.toThrow(/déjà liée à une autre personne/);
  });
});
