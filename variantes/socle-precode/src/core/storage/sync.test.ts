import '@/testRegistre';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FichierCollection } from '@core/domain/types';
import type { VueEnregistree } from '@core/vues/domain/types';
import { creerIdentite, identifiantPoste, nomCourt } from './identite';
import { resumerLignes, Synchronisation, texteResume, type CibleVisibilite, type ResumeChangements } from './sync';
import { CAMILLE, depot, dossierAvecVues, HUGO, T0, vue } from './testOutils';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

const ajouterVue = (v: VueEnregistree) => (f: FichierCollection<VueEnregistree>) => ({ ...f, records: [...f.records, v] });

class FausseVisibilite implements CibleVisibilite {
  visibilityState: DocumentVisibilityState = 'visible';
  private readonly ecouteurs = new Set<() => void>();
  addEventListener(_type: 'visibilitychange', ecouteur: () => void): void {
    this.ecouteurs.add(ecouteur);
  }
  removeEventListener(_type: 'visibilitychange', ecouteur: () => void): void {
    this.ecouteurs.delete(ecouteur);
  }
  changer(etat: DocumentVisibilityState): void {
    this.visibilityState = etat;
    for (const e of this.ecouteurs) e();
  }
  get nombre(): number {
    return this.ecouteurs.size;
  }
}

const NOMS: Record<string, string> = { 'h.martin': 'Hugo M.', 'c.roy': 'Camille R.', 'a.b': 'Anne B.', 'x.y': 'Xavier Y.' };
const nomDe = (login: string) => NOMS[login] ?? login;

describe('identité', () => {
  it('nom court', () => {
    expect(nomCourt('Hugo Martin')).toBe('Hugo M.');
    expect(nomCourt('Jean Pierre Dupont')).toBe('Jean Pierre D.');
    expect(nomCourt('Hugo M.')).toBe('Hugo M.');
    expect(nomCourt('Admin')).toBe('Admin');
  });

  it('identifiant de poste mémorisé, session unique par onglet', () => {
    const valeurs = new Map<string, string>();
    const stockage = { getItem: (k: string) => valeurs.get(k) ?? null, setItem: (k: string, v: string) => void valeurs.set(k, v) };
    const poste = identifiantPoste(stockage);
    expect(poste).toMatch(/^Poste-[A-Z0-9]{4}$/);
    expect(identifiantPoste(stockage)).toBe(poste);
    const a = creerIdentite('h.martin', 'Hugo M.', poste);
    const b = creerIdentite('h.martin', 'Hugo M.', poste);
    expect(a.session).not.toBe(b.session);
  });
});

describe('résumé des changements', () => {
  it('textes du bandeau', () => {
    expect(texteResume(1, ['Hugo M.'])).toBe('1 changement par Hugo M.');
    expect(texteResume(3, ['Hugo M.'])).toBe('3 changements par Hugo M.');
    expect(texteResume(5, ['Hugo M.', 'Camille R.'])).toBe('5 changements par Hugo M. et Camille R.');
    expect(texteResume(9, ['A', 'B', 'C', 'D'])).toBe('9 changements par A, B et 2 autres');
    expect(texteResume(2, [])).toBe('2 changements reçus');
    expect(texteResume(0, ['A'])).toBe('');
  });

  it('regroupe par auteur, du plus actif au moins actif', () => {
    const r = resumerLignes([{ user: 'c.roy' }, { user: 'h.martin' }, { user: 'h.martin' }], nomDe);
    expect(r.texte).toBe('3 changements par Hugo M. et Camille R.');
    expect(r.auteurs).toEqual([
      { user: 'h.martin', nom: 'Hugo M.', nombre: 2 },
      { user: 'c.roy', nom: 'Camille R.', nombre: 1 },
    ]);
  });
});

describe('synchronisation', () => {
  it('vérifie toutes les 15 s et résume « 3 changements par Hugo M. » d’après le journal', async () => {
    const adapter = dossierAvecVues();
    const camille = depot(adapter, CAMILLE);
    const hugo = depot(adapter, HUGO);
    await camille.load('vues');
    const recus: ResumeChangements[] = [];
    const visibilite = new FausseVisibilite();
    const sync = new Synchronisation({ depot: camille, visibilite, nomDe, onChangements: (r) => recus.push(r) });
    sync.demarrer();

    await vi.advanceTimersByTimeAsync(2_000);
    await hugo.mutate('vues', ajouterVue(vue('vue_hugo0001')));
    await hugo.mutate('vues', (f) => ({
      ...f,
      records: f.records.map((v) => (v.id === 'vue_00000001' ? { ...v, nom: 'Renommée' } : v)),
    }));
    await hugo.mutate('vues', ajouterVue(vue('vue_hugo0002')));
    expect(recus).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(13_000);
    expect(recus).toHaveLength(1);
    expect(recus[0]).toMatchObject({ cles: ['vues'], total: 3, texte: '3 changements par Hugo M.' });
    expect(camille.enCache('vues')?.records).toHaveLength(3);
    expect(sync.etat.derniere).toBe(T0 + 15_000);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(recus).toHaveLength(1);
    sync.arreter();
    expect(visibilite.nombre).toBe(0);
  });

  it('ne vérifie pas quand l’onglet est masqué, vérifie dès qu’il redevient visible', async () => {
    const adapter = dossierAvecVues();
    const camille = depot(adapter, CAMILLE);
    const hugo = depot(adapter, HUGO);
    await camille.load('vues');
    const visibilite = new FausseVisibilite();
    const verifierChangements = vi.spyOn(camille, 'verifierChangements');
    const recus: ResumeChangements[] = [];
    const sync = new Synchronisation({ depot: camille, visibilite, nomDe, onChangements: (r) => recus.push(r) });
    sync.demarrer();
    visibilite.changer('hidden');
    await hugo.mutate('vues', ajouterVue(vue('vue_hugo0001')));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(verifierChangements).not.toHaveBeenCalled();
    visibilite.changer('visible');
    await vi.advanceTimersByTimeAsync(0);
    expect(verifierChangements).toHaveBeenCalledTimes(1);
    expect(recus[0]?.texte).toBe('1 changement par Hugo M.');
    sync.arreter();
  });

  it('fichier modifié à la main (sans journal) : attribué à updatedBy', async () => {
    const adapter = dossierAvecVues();
    const camille = depot(adapter, CAMILLE);
    await camille.load('vues');
    await adapter.writeText(
      'projets/DEMO-2026/vues.json',
      JSON.stringify({ collection: 'vues', schema: 1, version: 2, updatedAt: '2026-10-20T08:00:00.000Z', updatedBy: 'x.y', records: [] }),
    );
    const sync = new Synchronisation({ depot: camille, visibilite: null, nomDe });
    const resume = await sync.verifier();
    expect(resume?.texte).toBe('1 changement par Xavier Y.');
  });

  it('dossier inaccessible : erreur mémorisée, sans exception', async () => {
    const adapter = dossierAvecVues();
    const camille = depot(adapter, CAMILLE);
    await camille.load('vues');
    vi.spyOn(adapter, 'list').mockRejectedValue(new Error('Dossier inaccessible'));
    const etats: (string | null)[] = [];
    const sync = new Synchronisation({ depot: camille, visibilite: null, onVerification: (e) => etats.push(e.erreur) });
    expect(await sync.verifier()).toBeNull();
    expect(etats).toEqual(['Dossier inaccessible']);
    expect(sync.etat.erreur).toBe('Dossier inaccessible');
  });
});
