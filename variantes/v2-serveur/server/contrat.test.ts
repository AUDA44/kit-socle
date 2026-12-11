// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CheminInvalideError, type StorageAdapter } from '../src/core/storage/adapter';
import { TypeEntreeError } from '../src/core/storage/errors';
import { HttpAdapter, JetonServeur } from '../src/core/storage/httpAdapter';
import { construireApp } from './app';
import { ouvrirBase } from './base';
import { fetchVers } from './fetchInject';

/** Suite de conformité du socle (adapter.contract.test.ts) rejouée sur le serveur V2, en mode installation. */
const IMPLEMENTATIONS: [nom: string, creer: () => StorageAdapter][] = [
  ['HttpAdapter + serveur V2', () => new HttpAdapter(new JetonServeur(null), '', fetchVers(construireApp({ db: ouvrirBase(':memory:') })))],
];

describe.each(IMPLEMENTATIONS)('%s', (_nom, creer) => {
  it('lit null pour un fichier absent, puis relit ce qui a été écrit', async () => {
    const a = creer();
    expect(await a.readText('projets.json')).toBeNull();
    expect(await a.readBinary('projets.json')).toBeNull();
    await a.writeText('projets.json', '{"é":"€"}\n');
    const lu = await a.readText('projets.json');
    expect(lu?.text).toBe('{"é":"€"}\n');
    expect(typeof lu?.lastModified).toBe('number');
  });

  it('crée les dossiers parents récursivement et accepte \\ et ./ dans les chemins', async () => {
    const a = creer();
    await a.writeText('projets\\DEMO-2026/./_locks/tickets.json.lock', 'x');
    expect(await a.exists('projets')).toBe(true);
    expect(await a.exists('projets/DEMO-2026/_locks')).toBe(true);
    expect((await a.readText('projets/DEMO-2026/_locks/tickets.json.lock'))?.text).toBe('x');
  });

  it('remplace le contenu et fait avancer lastModified', async () => {
    const a = creer();
    await a.writeText('a.json', 'un contenu long');
    const avant = await a.readText('a.json');
    await a.writeText('a.json', 'court');
    const apres = await a.readText('a.json');
    expect(apres?.text).toBe('court');
    expect(apres!.lastModified).toBeGreaterThan(avant!.lastModified);
  });

  it('écrit et relit du binaire', async () => {
    const a = creer();
    const octets = new Uint8Array([0, 1, 2, 250, 255]);
    await a.writeBinary('_backups/instantanes/x.zip', octets);
    octets[0] = 9;
    expect(Array.from((await a.readBinary('_backups/instantanes/x.zip'))!)).toEqual([0, 1, 2, 250, 255]);
  });

  it('liste un dossier trié (fichiers avec lastModified, sous-dossiers), vide si absent', async () => {
    const a = creer();
    await a.writeText('projets.json', '{}');
    await a.writeText('_admin/users.json', '{}');
    await a.writeText('Application.html', '<html>');
    const racine = await a.list('');
    expect(racine.map((e) => [e.name, e.kind])).toEqual([
      ['Application.html', 'file'],
      ['_admin', 'dir'],
      ['projets.json', 'file'],
    ]);
    expect(racine.find((e) => e.name === 'projets.json')?.lastModified).toEqual(expect.any(Number));
    expect(await a.list('_admin')).toEqual([expect.objectContaining({ name: 'users.json', kind: 'file' })]);
    expect(await a.list('inexistant')).toEqual([]);
    expect(await a.list('inexistant/sous')).toEqual([]);
  });

  it('exists distingue fichiers, dossiers et absents', async () => {
    const a = creer();
    await a.writeText('x/y.json', '{}');
    expect(await a.exists('x')).toBe(true);
    expect(await a.exists('x/y.json')).toBe(true);
    expect(await a.exists('x/z.json')).toBe(false);
    expect(await a.exists('x/y.json/sous')).toBe(false);
    expect(await a.exists('')).toBe(true);
  });

  it('supprime un fichier, un dossier avec son contenu, et ignore un absent', async () => {
    const a = creer();
    await a.writeText('d/a.json', '1');
    await a.writeText('d/s/b.json', '2');
    await a.writeText('c.json', '3');
    await a.remove('c.json');
    expect(await a.exists('c.json')).toBe(false);
    await a.remove('d');
    expect(await a.exists('d')).toBe(false);
    expect(await a.readText('d/s/b.json')).toBeNull();
    await expect(a.remove('absent.json')).resolves.toBeUndefined();
    await expect(a.remove('absent/x.json')).resolves.toBeUndefined();
  });

  it('createIfAbsent crée une seule fois et n’écrase jamais', async () => {
    const a = creer();
    expect(await a.createIfAbsent('_locks/tickets.json.lock', 'session-1')).toBe(true);
    expect(await a.createIfAbsent('_locks/tickets.json.lock', 'session-2')).toBe(false);
    expect((await a.readText('_locks/tickets.json.lock'))?.text).toBe('session-1');
    await a.remove('_locks/tickets.json.lock');
    expect(await a.createIfAbsent('_locks/tickets.json.lock', 'session-2')).toBe(true);
  });

  it('refuse les chemins dangereux ou vides', async () => {
    const a = creer();
    await expect(a.writeText('../hors.json', 'x')).rejects.toBeInstanceOf(CheminInvalideError);
    await expect(a.readText('a/../../b.json')).rejects.toBeInstanceOf(CheminInvalideError);
    await expect(a.writeText('', 'x')).rejects.toBeInstanceOf(CheminInvalideError);
    await expect(a.writeText('a:b.json', 'x')).rejects.toBeInstanceOf(CheminInvalideError);
    await expect(a.remove('')).rejects.toBeInstanceOf(CheminInvalideError);
  });

  it('signale un fichier à la place d’un dossier (et inversement)', async () => {
    const a = creer();
    await a.writeText('f.json', '{}');
    await a.writeText('d/x.json', '{}');
    await expect(a.writeText('f.json/x.json', '{}')).rejects.toBeInstanceOf(TypeEntreeError);
    await expect(a.writeText('d', '{}')).rejects.toBeInstanceOf(TypeEntreeError);
    await expect(a.readText('d')).rejects.toBeInstanceOf(TypeEntreeError);
    await expect(a.list('f.json')).rejects.toBeInstanceOf(TypeEntreeError);
  });
});
