import { describe, expect, it } from 'vitest';
import { fabriqueFauxDossier } from '../../../tests/fakes/fauxDossier';
import { PermissionRefuseeError } from './errors';
import {
  demanderPermission,
  estAnnulation,
  estRepertoireFsa,
  etatPermission,
  FsaAdapter,
  selecteurDisponible,
  type RepertoireFsa,
} from './fsaAdapter';

const faux = (options?: Parameters<ReturnType<typeof fabriqueFauxDossier>['creerRacine']>[0]) => fabriqueFauxDossier().creerRacine(options);

describe('FsaAdapter', () => {
  it('expose le nom du dossier choisi et écrit des fichiers lisibles dans l’arborescence réelle', async () => {
    const racine = faux({ nom: 'Application-partage' });
    const a = new FsaAdapter(racine);
    expect(a.kind).toBe('fsa');
    expect(a.nom).toBe('Application-partage');
    await a.writeText('projets/DEMO-2026/tickets.json', '{\n  "records": []\n}\n');
    expect(racine.instantane()).toEqual({ 'projets/DEMO-2026/tickets.json': '{\n  "records": []\n}\n' });
    expect(racine.dossiers()).toEqual(['projets', 'projets/DEMO-2026']);
  });

  it('lit les fichiers déjà présents dans le dossier', async () => {
    const a = new FsaAdapter(faux({ fichiers: { 'projets.json': '{"a":1}', 'Application.html': '<html>' } }));
    expect((await a.readText('projets.json'))?.text).toBe('{"a":1}');
    expect((await a.list('')).map((e) => e.name)).toEqual(['Application.html', 'projets.json']);
  });

  it('écriture atomique : un échec en cours d’écriture laisse l’ancien contenu intact', async () => {
    const racine = faux();
    const a = new FsaAdapter(racine);
    await a.writeText('tickets.json', 'ancien');
    racine.faireEchouerEcriture('tickets.json');
    await expect(a.writeText('tickets.json', 'nouveau')).rejects.toThrow(/en cours d’utilisation/);
    expect((await a.readText('tickets.json'))?.text).toBe('ancien');
  });

  it('traduit un refus d’accès en PermissionRefuseeError', async () => {
    const racine = faux();
    const a = new FsaAdapter(racine);
    await a.writeText('a.json', '1');
    racine.definirPermission('denied');
    await expect(a.readText('a.json')).rejects.toBeInstanceOf(PermissionRefuseeError);
    await expect(a.writeText('a.json', '2')).rejects.toBeInstanceOf(PermissionRefuseeError);
    await expect(a.exists('a.json')).rejects.toBeInstanceOf(PermissionRefuseeError);
    await expect(a.list('')).rejects.toBeInstanceOf(PermissionRefuseeError);
  });

  it('createIfAbsent renvoie false si un autre poste a écrit entre la vérification et la relecture', async () => {
    const racine = faux();
    const a = new FsaAdapter(racine);
    const autre = new FsaAdapter(racine);
    const ecrireOriginal = a.writeText.bind(a);
    a.writeText = async (chemin, texte) => {
      await ecrireOriginal(chemin, texte);
      await autre.writeText(chemin, 'jeton-autre-poste');
    };
    expect(await a.createIfAbsent('_locks/x.lock', 'mon-jeton')).toBe(false);
  });
});

describe('permissions et sélecteur', () => {
  it('etatPermission / demanderPermission suivent le navigateur', async () => {
    const racine = faux({ permission: 'prompt', reponseDemande: 'granted' });
    expect(await etatPermission(racine)).toBe('prompt');
    expect(await demanderPermission(racine)).toBe('granted');
    expect(await etatPermission(racine)).toBe('granted');
    const refuse = faux({ permission: 'prompt', reponseDemande: 'denied' });
    expect(await demanderPermission(refuse)).toBe('denied');
  });

  it('sans API de permission : accès considéré comme accordé ; exception = refus', async () => {
    const racine = faux();
    const sansApi: RepertoireFsa = { ...racine, queryPermission: undefined, requestPermission: undefined };
    expect(await etatPermission(sansApi)).toBe('granted');
    expect(await demanderPermission(sansApi)).toBe('granted');
    const enErreur: RepertoireFsa = {
      ...racine,
      queryPermission: () => Promise.reject(new Error('x')),
      requestPermission: () => Promise.reject(new Error('x')),
    };
    expect(await etatPermission(enErreur)).toBe('prompt');
    expect(await demanderPermission(enErreur)).toBe('denied');
  });

  it('reconnaît un handle de dossier, le sélecteur et l’annulation', () => {
    expect(estRepertoireFsa(faux())).toBe(true);
    expect(estRepertoireFsa({ kind: 'directory' })).toBe(false);
    expect(estRepertoireFsa(null)).toBe(false);
    expect(selecteurDisponible({})).toBe(false);
    expect(selecteurDisponible({ showDirectoryPicker: async () => faux() })).toBe(true);
    expect(estAnnulation(new DOMException('annulé', 'AbortError'))).toBe(true);
    expect(estAnnulation(new Error('autre'))).toBe(false);
  });
});
