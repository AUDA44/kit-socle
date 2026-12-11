import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { fauxSupabase } from '../../../tests/fakes/fauxSupabase';
import { changerMotDePasse, creerPremierAdministrateur, lireComptes } from '@core/auth/session';
import { creerIdentite } from './identite';
import { etatDossier, initialiserDossier } from './initialisation';
import { Depot } from './repository';
import { cleDeCollection, ErreurSupabase, SessionSupabase, SupabaseAdapter } from './supabaseAdapter';

const ITERATIONS = 1000;

async function installe() {
  const faux = fauxSupabase();
  faux.comptes.set('marie@exemple.fr', 'MotDePasse1');
  const adapter = new SupabaseAdapter(faux);
  const session = new SessionSupabase(faux, 'exemple.fr');
  expect(await etatDossier(adapter)).toBe('vide');
  await initialiserDossier(adapter, { code: 'ALPHA', nom: 'Projet Alpha' }, '2026-01-05T08:00:00.000Z');
  expect(await session.preparerInstallation('marie', 'MotDePasse1')).toBe(true);
  await creerPremierAdministrateur(adapter, { nom: 'Marie', login: 'marie', motDePasse: 'MotDePasse1' }, { iterations: ITERATIONS });
  return { faux, adapter, session };
}

describe('SupabaseAdapter · rangement', () => {
  it('reconnaît les fichiers des collections déclarées (racine et projet)', () => {
    expect(cleDeCollection('projets.json')).toBe('code');
    expect(cleDeCollection('_admin/users.json')).toBe('login');
    expect(cleDeCollection('projets/ALPHA/projet.json')).toBeNull();
    expect(cleDeCollection('_backups/fichiers/projets/x.json')).toBeNull();
  });

  it('installation, premier administrateur, dépôt : collections rangées objet par objet, sans empreinte', async () => {
    const { faux, adapter } = await installe();
    expect(faux.objets('projets.json')).toEqual([expect.objectContaining({ code: 'ALPHA' })]);
    const comptes = faux.objets('_admin/users.json') as { login: string; hash: string }[];
    expect(comptes.map((c) => c.login)).toEqual(['marie', 'admin.reel']);
    expect(comptes.every((c) => c.hash === 'masque')).toBe(true);
    const lus = await lireComptes(adapter);
    expect(lus.ok && lus.utilisateurs.map((u) => u.login)).toEqual(['marie', 'admin.reel']);

    const depot = new Depot({ adapter, dossierProjet: '', identite: creerIdentite('marie', 'Marie') });
    await depot.mutate('projets', (d) => ({
      ...d,
      records: [...d.records, { ...d.records[0]!, code: 'BETA', nom: 'Bêta', dossier: 'projets/BETA' }],
    }));
    expect(faux.objets('projets.json')).toHaveLength(2);
    expect(faux.appels).toContain('creer_fichier_si_absent');
  });

  it('collection aux identifiants en double : rangée comme un fichier, relue à l’identique', async () => {
    const faux = fauxSupabase();
    const a = new SupabaseAdapter(faux);
    const texte = JSON.stringify({ collection: 'projets', records: [{ code: 'A' }, { code: 'A' }] });
    await a.writeText('projets.json', texte);
    expect(faux.objets('projets.json')).toEqual([]);
    expect((await a.readText('projets.json'))?.text).toBe(texte);
  });

  it('traduit les refus de la base en messages clairs', async () => {
    const faux = fauxSupabase();
    const a = new SupabaseAdapter(faux);
    faux.echouer('lire', { code: '42501', message: 'acces_refuse' });
    await expect(a.readText('projets/ALPHA/projet.json')).rejects.toThrow(/Accès refusé par Supabase/);
    faux.echouer('lire', { code: '28000', message: 'session_requise' });
    await expect(a.readText('projets/ALPHA/projet.json')).rejects.toThrow(/session a expiré/);
    faux.echouer('ecrire_collection', {
      code: '42501',
      message: 'premier_administrateur',
      details: 'Le premier administrateur doit être le compte connecté.',
    });
    await expect(a.writeText('projets.json', '{"records":[]}')).rejects.toThrow(/premier administrateur doit être/);
    faux.echouer('nature', 'reseau');
    await expect(a.exists('projets.json')).rejects.toThrow(/injoignable/);
    faux.echouer('lister', { message: 'Failed to fetch' });
    await expect(a.list('')).rejects.toThrow(/injoignable/);
    faux.echouer('supprimer', { code: 'XX000', message: 'interne' });
    await expect(a.remove('x.json')).rejects.toBeInstanceOf(ErreurSupabase);
  });
});

describe('SessionSupabase', () => {
  it('identifiant → adresse du domaine ; adresse complète acceptée ; domaine manquant signalé', () => {
    const faux = fauxSupabase();
    expect(new SessionSupabase(faux, 'Exemple.fr').adresse(' Marie ')).toBe('marie@exemple.fr');
    expect(new SessionSupabase(faux, undefined).adresse('paul@autre.fr')).toBe('paul@autre.fr');
    expect(() => new SessionSupabase(faux, undefined).adresse('paul')).toThrow(/VITE_DOMAINE_COMPTES/);
  });

  it('ouvre, ferme, reprend la session ; change le mot de passe après vérification de l’actuel', async () => {
    const { faux, adapter, session } = await installe();
    expect(session.ouverte()).toBe(true);
    expect(await new SessionSupabase(faux, 'exemple.fr').restaurer().then((s) => s.ouverte())).toBe(true);
    await expect(session.changerMotDePasse('marie', 'faux', 'Nouveau-2026')).rejects.toThrow(/actuel est incorrect/);
    await session.changerMotDePasse('marie', 'MotDePasse1', 'Nouveau-2026');
    await changerMotDePasse(adapter, { login: 'marie', nom: 'Marie' }, 'Nouveau-2026', { iterations: ITERATIONS });
    expect(faux.comptes.get('marie@exemple.fr')).toBe('Nouveau-2026');
    await session.fermer();
    expect(session.ouverte()).toBe(false);
    expect(await session.ouvrir('marie', 'MotDePasse1')).toBe(false);
    expect(await session.ouvrir('marie', 'Nouveau-2026')).toBe(true);
    faux.connecte = null;
    expect(await new SessionSupabase(faux, 'exemple.fr').restaurer().then((s) => s.ouverte())).toBe(false);
  });
});

describe('journal de la base (RGPD, 0002_conformite)', () => {
  it('purge avant une date et lignes d’une personne, par les fonctions dédiées', async () => {
    const faux = fauxSupabase();
    faux.journalBase = [
      { le: '2024-01-01T00:00:00.000Z', par: 'paul', id: 'T1' },
      { le: '2026-10-01T00:00:00.000Z', par: 'marie', id: 'paul' },
      { le: '2026-10-02T00:00:00.000Z', par: 'marie', id: 'T2' },
    ];
    const adapter = new SupabaseAdapter(faux);
    expect(await adapter.journalBase.lignesDe('paul', ['paul'])).toHaveLength(2);
    expect(await adapter.journalBase.purgerAvant('2024-11-01T00:00:00.000Z')).toBe(1);
    expect(faux.journalBase.map((l) => l.id)).toEqual(['paul', 'T2']);
    expect(faux.appels).toEqual(['journal_personne', 'purger_journal']);
  });

  it('refus d’un compte non administrateur remonté comme erreur de droits', async () => {
    const faux = fauxSupabase();
    faux.echouer('purger_journal', { code: '42501', message: 'acces_refuse', details: 'journal' });
    await expect(new SupabaseAdapter(faux).journalBase.purgerAvant('2024-11-01T00:00:00.000Z')).rejects.toThrow(/Accès refusé/);
  });
});
