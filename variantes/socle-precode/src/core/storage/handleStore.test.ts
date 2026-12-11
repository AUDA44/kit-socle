import { describe, expect, it } from 'vitest';
import { fabriqueFauxDossier } from '../../../tests/fakes/fauxDossier';
import { HandleStore, magasinIndexedDb, magasinMemoire, type MagasinCleValeur } from './handleStore';

const enPanne: MagasinCleValeur = {
  lire: () => Promise.reject(new Error('panne')),
  ecrire: () => Promise.reject(new DOMException('non clonable', 'DataCloneError')),
  supprimer: () => Promise.reject(new Error('panne')),
};

describe('HandleStore', () => {
  it('mémorise, relit et oublie la racine', async () => {
    const store = new HandleStore(magasinMemoire());
    expect(await store.lireRacine()).toBeNull();
    const racine = fabriqueFauxDossier().creerRacine();
    expect(await store.memoriserRacine(racine)).toBe(true);
    expect(await store.lireRacine()).toBe(racine);
    await store.oublierRacine();
    expect(await store.lireRacine()).toBeNull();
  });

  it('ignore une valeur mémorisée qui n’est pas un dossier', async () => {
    const store = new HandleStore(magasinMemoire({ racine: { kind: 'file' } }));
    expect(await store.lireRacine()).toBeNull();
  });

  it('préférences simples', async () => {
    const magasin = magasinMemoire();
    const store = new HandleStore(magasin);
    expect(await store.lirePreference('projet')).toBeUndefined();
    expect(await store.ecrirePreference('projet', 'DEMO-2026')).toBe(true);
    expect(await store.lirePreference('projet')).toBe('DEMO-2026');
    magasin.contenu.set('pref:objet', { a: 1 });
    expect(await store.lirePreference('objet')).toBeUndefined();
  });

  it('ne lève jamais : IndexedDB absent ou en panne = rien de mémorisé', async () => {
    for (const store of [new HandleStore(enPanne), new HandleStore(magasinIndexedDb(undefined))]) {
      expect(await store.lireRacine()).toBeNull();
      expect(await store.memoriserRacine(fabriqueFauxDossier().creerRacine())).toBe(false);
      await expect(store.oublierRacine()).resolves.toBeUndefined();
      expect(await store.lirePreference('x')).toBeUndefined();
      expect(await store.ecrirePreference('x', 1)).toBe(false);
    }
  });
});
