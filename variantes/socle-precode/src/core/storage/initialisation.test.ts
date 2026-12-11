import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { fabriqueFauxDossier } from '../../../tests/fakes/fauxDossier';
import { SCHEMAS_COLLECTIONS } from '@core/domain/collections';
import { valider } from '@core/domain/schemas';
import { fichierProjetSchema } from '@core/projet/data/schema';
import type { StorageAdapter } from './adapter';
import { FsaAdapter } from './fsaAdapter';
import { AUTEUR_INITIALISATION, DossierDejaInitialiseError, etatDossier, initialiserDossier } from './initialisation';
import { MemoryAdapter } from './memoryAdapter';

const H = '2026-10-19T08:00:00.000Z';
const SAISIE = { code: 'DEMO-2026', nom: 'Projet de démonstration' };

const FICHIERS_ATTENDUS = [
  'projets/DEMO-2026/projet.json',
  'projets/DEMO-2026/personnes.json',
  'projets/DEMO-2026/vues.json',
  '_admin/users.json',
  'projets.json',
];

describe.each<[string, () => StorageAdapter]>([
  ['MemoryAdapter', () => new MemoryAdapter({ fichiers: { 'Application.html': '<html>' } })],
  ['FsaAdapter', () => new FsaAdapter(fabriqueFauxDossier().creerRacine({ fichiers: { 'Application.html': '<html>' } }))],
])('initialisation (%s)', (_nom, creer) => {
  it('un dossier sans projets.json est vide, même s’il contient Application.html', async () => {
    expect(await etatDossier(creer())).toBe('vide');
  });

  it('crée la structure complète, lisible et valide au schéma', async () => {
    const a = creer();
    const crees = await initialiserDossier(a, SAISIE, H);
    // Ordre : collections des modules selon leur « ordre », projets.json toujours en dernier (marque d'un dossier initialisé).
    expect([...crees].sort()).toEqual([...FICHIERS_ATTENDUS].sort());
    expect(crees.at(-1)).toBe('projets.json');
    expect(await etatDossier(a)).toBe('initialise');

    const projets = (await a.readText('projets.json'))!.text;
    expect(projets.startsWith('{\n  "collection": "projets",\n')).toBe(true);
    expect(projets.endsWith('}\n')).toBe(true);
    const r = valider(SCHEMAS_COLLECTIONS.projets, JSON.parse(projets));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.donnees.version).toBe(1);
      expect(r.donnees.updatedBy).toBe(AUTEUR_INITIALISATION);
      expect(r.donnees.records).toEqual([
        expect.objectContaining({ code: 'DEMO-2026', nom: SAISIE.nom, dossier: 'projets/DEMO-2026', actif: true }),
      ]);
    }
    const users = valider(SCHEMAS_COLLECTIONS.users, JSON.parse((await a.readText('_admin/users.json'))!.text));
    expect(users.ok && users.donnees.records).toEqual([]);
    expect(valider(fichierProjetSchema, JSON.parse((await a.readText('projets/DEMO-2026/projet.json'))!.text)).ok).toBe(true);
    const vues = valider(SCHEMAS_COLLECTIONS.vues, JSON.parse((await a.readText('projets/DEMO-2026/vues.json'))!.text));
    expect(vues.ok && vues.donnees.version).toBe(0);
    expect((await a.readText('Application.html'))?.text).toBe('<html>');
  });

  it('refuse de réinitialiser un dossier déjà initialisé', async () => {
    const a = creer();
    await initialiserDossier(a, SAISIE, H);
    await expect(initialiserDossier(a, { code: 'AUTRE', nom: 'Autre' }, H)).rejects.toBeInstanceOf(DossierDejaInitialiseError);
  });

  it('reprend une initialisation interrompue sans écraser les fichiers déjà présents', async () => {
    const a = creer();
    await a.writeText('projets/DEMO-2026/vues.json', '{"modifie": true}');
    await a.writeText('_admin/users.json', '{"existant": true}');
    const crees = await initialiserDossier(a, SAISIE, H);
    expect(crees).not.toContain('projets/DEMO-2026/vues.json');
    expect(crees).not.toContain('_admin/users.json');
    expect(crees).toContain('projets.json');
    expect((await a.readText('projets/DEMO-2026/vues.json'))?.text).toBe('{"modifie": true}');
    expect((await a.readText('_admin/users.json'))?.text).toBe('{"existant": true}');
  });
});
