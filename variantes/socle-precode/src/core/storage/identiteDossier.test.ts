import { describe, expect, it } from 'vitest';
import { magasinMemoire } from './handleStore';
import { identifierDossier, identifierStockage } from './identiteDossier';
import type { RepertoireFsa } from './fsaAdapter';
import { MemoryAdapter } from './memoryAdapter';

const identifiants = new WeakMap<object, string>();

function racine(nom: string, identifiant: string, comparable = true): RepertoireFsa {
  const resultat: RepertoireFsa = {
    kind: 'directory',
    name: nom,
    async getDirectoryHandle() {
      throw new Error('Non utilisé');
    },
    async getFileHandle() {
      throw new Error('Non utilisé');
    },
    async removeEntry() {
      throw new Error('Non utilisé');
    },
    values() {
      return (async function* () {})();
    },
    ...(comparable
      ? {
          async isSameEntry(autre: RepertoireFsa) {
            return identifiants.get(autre) === identifiant;
          },
        }
      : {}),
  };
  identifiants.set(resultat, identifiant);
  return resultat;
}

describe('identifierDossier', () => {
  it('utilise une identité de démonstration et refuse un adaptateur non identifiable', async () => {
    const adaptateur = new MemoryAdapter();
    const magasin = magasinMemoire();

    await expect(identifierStockage(adaptateur, magasin, true)).resolves.toEqual({ ok: true, id: 'demo' });
    await expect(identifierStockage(adaptateur, magasin, false)).resolves.toMatchObject({
      ok: false,
      erreur: 'Impossible d’identifier le dossier du projet de manière fiable.',
    });
  });

  it('retrouve la même racine avec un handle différent', async () => {
    const magasin = magasinMemoire();
    const premier = await identifierDossier(racine('Projet', 'A'), magasin);
    const relu = await identifierDossier(racine('Projet', 'A'), magasin);

    expect(premier.ok).toBe(true);
    expect(relu).toEqual(premier);
  });

  it('distingue deux racines qui ont le même nom', async () => {
    const magasin = magasinMemoire();
    const premier = await identifierDossier(racine('Projet', 'A'), magasin);
    const second = await identifierDossier(racine('Projet', 'B'), magasin);

    expect(premier.ok && second.ok && second.id).not.toBe(premier.ok ? premier.id : null);
  });

  it('signale une comparaison ou une persistance impossible', async () => {
    const sansComparaison = await identifierDossier(racine('Projet', 'A', false), magasinMemoire());
    const stockageEnLectureSeule = {
      async lire() {
        return undefined;
      },
      async ecrire() {
        throw new Error('IndexedDB inaccessible');
      },
      async supprimer() {},
    };

    expect(sansComparaison.ok).toBe(false);
    await expect(identifierDossier(racine('Projet', 'A'), stockageEnLectureSeule)).resolves.toMatchObject({
      ok: false,
      erreur: 'Le navigateur ne peut pas mémoriser l’identité de ce dossier.',
    });
  });
});
