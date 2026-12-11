import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { fabriqueFauxDossier, type OptionsFauxDossier } from '../../../../tests/fakes/fauxDossier';
import { HandleStore, magasinMemoire } from '@core/storage/handleStore';
import type { FenetreAvecSelecteur, RepertoireFsa } from '@core/storage/fsaAdapter';
import { autoriserAcces, choisirDossier, demarrer, initialiser, type DependancesDemarrage, type EtatDemarrage } from './acces';

const H = '2026-10-19T08:00:00.000Z';

function poste(selecteur?: () => Promise<RepertoireFsa>) {
  const magasin = magasinMemoire();
  const fenetre: FenetreAvecSelecteur = selecteur ? { showDirectoryPicker: selecteur } : {};
  const deps: DependancesDemarrage = { fenetre, magasin: new HandleStore(magasin), maintenant: () => H };
  return { deps, magasin };
}

function dossier(options?: OptionsFauxDossier) {
  return fabriqueFauxDossier().creerRacine({ nom: 'Application', ...options });
}

function etape(e: EtatDemarrage | null) {
  return e?.etape;
}

describe('démarrage', () => {
  it('navigateur sans showDirectoryPicker → incompatible', async () => {
    expect(await demarrer(poste().deps)).toEqual({ etape: 'incompatible' });
  });

  it('premier lancement → choisir ; dossier vide → assistant → structure créée → prêt', async () => {
    const racine = dossier({ fichiers: { 'Application.html': '<html>' } });
    const { deps } = poste(async () => racine);
    expect(await demarrer(deps)).toEqual({ etape: 'choisir' });

    const choisi = await choisirDossier(deps);
    expect(etape(choisi)).toBe('initialiser');
    if (choisi?.etape !== 'initialiser') return;
    expect(choisi.nom).toBe('Application');

    const pret = await initialiser(choisi.adapter, choisi.nom, { code: 'DEMO-2026', nom: 'Variables' }, deps);
    expect(etape(pret)).toBe('pret');
    expect(Object.keys(racine.instantane())).toEqual(
      expect.arrayContaining(['projets.json', '_admin/users.json', 'projets/DEMO-2026/personnes.json']),
    );
  });

  it('rechargement : le dossier mémorisé est retrouvé sans le redemander', async () => {
    const racine = dossier({ fichiers: { 'projets.json': '{}' } });
    const { deps, magasin } = poste(async () => racine);
    expect(etape(await choisirDossier(deps))).toBe('pret');

    const apresRechargement: DependancesDemarrage = { ...deps, magasin: new HandleStore(magasin) };
    const etat = await demarrer(apresRechargement);
    expect(etape(etat)).toBe('pret');
    if (etat.etape === 'pret') expect(etat.adapter.kind).toBe('fsa');
  });

  it('rechargement avec permission à redemander → bandeau, puis un clic suffit', async () => {
    const racine = dossier({ fichiers: { 'projets.json': '{}' } });
    const { deps, magasin } = poste(async () => racine);
    await choisirDossier(deps);
    racine.definirPermission('prompt');

    const etat = await demarrer({ ...deps, magasin: new HandleStore(magasin) });
    expect(etat).toEqual({ etape: 'autoriser', racine, nom: 'Application' });
    if (etat.etape !== 'autoriser') return;
    expect(etape(await autoriserAcces(etat.racine))).toBe('pret');
  });

  it('autorisation refusée → message, on reste sur le bandeau', async () => {
    const racine = dossier({ permission: 'prompt', reponseDemande: 'denied' });
    const etat = await autoriserAcces(racine);
    expect(etat.etape).toBe('autoriser');
    if (etat.etape === 'autoriser') expect(etat.erreur).toMatch(/refusé/);
    racine.definirPermission('denied');
    const { deps, magasin } = poste(async () => racine);
    await magasin.ecrire('racine', racine);
    const auDemarrage = await demarrer(deps);
    expect(auDemarrage.etape === 'autoriser' && auDemarrage.erreur).toMatch(/refusé/);
  });

  it('annulation du sélecteur → null ; autre erreur → message', async () => {
    const annule = poste(() => Promise.reject(new DOMException('annulé', 'AbortError')));
    expect(await choisirDossier(annule.deps)).toBeNull();
    const panne = poste(() => Promise.reject(new DOMException('système', 'SecurityError')));
    const etat = await choisirDossier(panne.deps);
    expect(etat?.etape === 'choisir' && etat.erreur).toMatch(/n’a pas pu être lu/);
  });

  it('mémorisation impossible (IndexedDB indisponible) : le dossier s’ouvre quand même', async () => {
    const racine = dossier({ fichiers: { 'projets.json': '{}' } });
    const { deps } = poste(async () => racine);
    const sansMemoire: DependancesDemarrage = {
      ...deps,
      magasin: new HandleStore({
        lire: () => Promise.reject(new Error('x')),
        ecrire: () => Promise.reject(new Error('x')),
        supprimer: () => Promise.reject(new Error('x')),
      }),
    };
    expect(etape(await choisirDossier(sansMemoire))).toBe('pret');
    expect(await demarrer(sansMemoire)).toEqual({ etape: 'choisir' });
  });
});
