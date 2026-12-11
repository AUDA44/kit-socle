// @vitest-environment node
import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { hacherMotDePasse } from '../src/core/auth/crypto';
import { changerMotDePasse, creerPremierAdministrateur, lireComptes } from '../src/core/auth/session';
import type { Utilisateur } from '../src/core/domain/types';
import { creerIdentite } from '../src/core/storage/identite';
import { HttpAdapter, JetonServeur, SessionServeur } from '../src/core/storage/httpAdapter';
import { etatDossier, initialiserDossier } from '../src/core/storage/initialisation';
import { Depot } from '../src/core/storage/repository';
import { construireApp } from './app';
import { ouvrirBase } from './base';
import { fetchVers } from './fetchInject';

const ITERATIONS = 1000;

/** Un poste client : adaptateur et session partageant le même jeton, branchés sur le serveur en mémoire. */
function poste(requete: typeof fetch) {
  const jeton = new JetonServeur(null);
  return { adapter: new HttpAdapter(jeton, '', requete), session: new SessionServeur(jeton, '', requete) };
}

async function compte(login: string, role: string, motDePasse: string): Promise<Utilisateur> {
  return {
    login,
    personneId: null,
    nom: login,
    actif: true,
    ...(await hacherMotDePasse(motDePasse, { iterations: ITERATIONS })),
    doitChangerMotDePasse: false,
    roles: { '*': role },
    derniereConnexion: null,
  } as Utilisateur;
}

/** Serveur neuf, initialisé par l'assistant, avec l'administrateur « marie » et deux comptes ajoutés par elle. */
async function installer() {
  const db = ouvrirBase(':memory:');
  const requete = fetchVers(construireApp({ db }));
  const admin = poste(requete);
  expect(await admin.session.etat()).toEqual({ ok: true, installation: true });
  expect(await admin.session.ouvrirInstallation()).toBe(true);
  expect(await etatDossier(admin.adapter)).toBe('vide');
  await initialiserDossier(admin.adapter, { code: 'ALPHA', nom: 'Projet Alpha' }, '2026-01-05T08:00:00.000Z');
  await creerPremierAdministrateur(admin.adapter, { nom: 'Marie', login: 'marie', motDePasse: 'MotDePasse1' }, { iterations: ITERATIONS });
  // Le jeton d'installation est devenu la session de l'administrateur ; un second jeton n'est plus délivré.
  expect(await admin.adapter.readText('projets/ALPHA/projet.json')).not.toBeNull();
  expect(await poste(requete).session.ouvrirInstallation()).toBe(false);
  expect(await admin.session.ouvrir('marie', 'MotDePasse1')).toBe(true);
  const depot = new Depot({ adapter: admin.adapter, dossierProjet: '', identite: creerIdentite('marie', 'Marie') });
  const paul = await compte('paul', 'contributeur', 'Equipe-2026');
  const luc = await compte('luc', 'lecteur', 'Lecteur-2026');
  await depot.mutate('users', (d) => ({ ...d, records: [...d.records, paul, luc] }));
  return { db, requete, admin };
}

describe('serveur V2 · socle précodé de bout en bout', () => {
  it('sans session : ni les comptes ni les projets ne sont exposés (fiche fictive, liste vide)', async () => {
    const { requete } = await installer();
    const anonyme = poste(requete);
    const lus = await lireComptes(anonyme.adapter);
    expect(lus.ok).toBe(true);
    const comptes = lus.ok ? lus.utilisateurs : [];
    expect(comptes.map((c) => c.login)).toEqual(['compte-protege']);
    expect(comptes[0]).toMatchObject({ actif: false, hash: 'masque' });
    const projets = await anonyme.adapter.readText('projets.json');
    expect(projets && (JSON.parse(projets.text) as { records: unknown[] }).records).toEqual([]);
    await expect(anonyme.adapter.readText('projets/ALPHA/projet.json')).rejects.toThrow(/session a expiré/);
    await expect(anonyme.adapter.writeText('projets/ALPHA/x.json', '{}')).rejects.toThrow(/session a expiré/);
  });

  it('validations qualité (v21) : le rôle Qualité ajoute, ne retire ni ne supprime ; un contributeur n’écrit pas', async () => {
    const { requete, admin } = await installer();
    const depot = new Depot({ adapter: admin.adapter, dossierProjet: '', identite: creerIdentite('marie', 'Marie') });
    const qualite = await compte('quentin', 'qualite', 'Qualite-2026');
    await depot.mutate('users', (d) => ({ ...d, records: [...d.records, qualite] }));
    const q = poste(requete);
    expect(await q.session.ouvrir('quentin', 'Qualite-2026')).toBe(true);
    const f = (ids: string[]) => JSON.stringify({ collection: 'validationsQualite', records: ids.map((id) => ({ id, reponse: 'non' })) });
    await q.adapter.writeText('_qualite/validations.json', f(['VQ-001']));
    await q.adapter.writeText('_qualite/validations.json', f(['VQ-001', 'VQ-002']));
    await expect(q.adapter.writeText('_qualite/validations.json', f(['VQ-002']))).rejects.toThrow();
    await expect(q.adapter.remove('_qualite/validations.json')).rejects.toThrow();
    await expect(q.adapter.remove('_qualite')).rejects.toThrow();
    await expect(q.adapter.writeText('projets/ALPHA/x.json', '{}')).rejects.toThrow();
    // v22.2 : le rôle Qualité ne lit ni ne liste les données d'un projet.
    await admin.adapter.writeText('projets/ALPHA/lu-qualite.json', '{}');
    await expect(q.adapter.readText('projets/ALPHA/lu-qualite.json')).rejects.toThrow();
    await expect(q.adapter.list('projets/ALPHA')).rejects.toThrow();
    expect(await q.adapter.list('projets')).toEqual([]);
    expect(await q.adapter.readText('_qualite/validations.json')).not.toBeNull();
    const p = poste(requete);
    expect(await p.session.ouvrir('paul', 'Equipe-2026')).toBe(true);
    await expect(p.adapter.writeText('_qualite/validations.json', f(['VQ-001', 'VQ-002', 'VQ-003']))).rejects.toThrow();
    expect(JSON.parse((await p.adapter.readText('_qualite/validations.json'))!.text).records).toHaveLength(2);
    await admin.adapter.remove('_qualite/validations.json');
  });

  it('le serveur vérifie le mot de passe et délivre la session', async () => {
    const { requete } = await installer();
    const p = poste(requete);
    expect(await p.session.ouvrir('paul', 'mauvais')).toBe(false);
    expect(p.session.ouverte()).toBe(false);
    expect(await p.session.ouvrir(' Paul ', 'Equipe-2026')).toBe(true);
    expect(p.session.ouverte()).toBe(true);
    expect(await p.adapter.readText('projets/ALPHA/projet.json')).not.toBeNull();
    await p.session.fermer();
    expect(p.session.ouverte()).toBe(false);
    await expect(p.adapter.readText('projets/ALPHA/projet.json')).rejects.toThrow(/session a expiré/);
  });

  it('un compte non administrateur change son mot de passe sans toucher aux autres comptes', async () => {
    const { requete, admin } = await installer();
    const p = poste(requete);
    await p.session.ouvrir('paul', 'Equipe-2026');
    const lus = await lireComptes(p.adapter);
    const comptes = lus.ok ? lus.utilisateurs : [];
    expect(comptes.find((c) => c.login === 'paul')?.hash).not.toBe('masque');
    expect(comptes.find((c) => c.login === 'marie')?.hash).toBe('masque');

    await changerMotDePasse(p.adapter, { login: 'paul', nom: 'paul' }, 'Nouveau-2026', { iterations: ITERATIONS });
    expect(await poste(requete).session.ouvrir('paul', 'Nouveau-2026')).toBe(true);
    expect(await poste(requete).session.ouvrir('marie', 'MotDePasse1')).toBe(true);

    // Copie avant écriture et journal : le serveur y a rangé les vraies empreintes (copie) et les a retirées (journal).
    const copies = await admin.adapter.list('_admin/_backups/fichiers/users');
    expect(copies.length).toBeGreaterThan(0);
    const derniere = await admin.adapter.readText(`_admin/_backups/fichiers/users/${copies.at(-1)!.name}`);
    expect(derniere?.text).not.toContain('"masque"');
    await expect(p.adapter.readText(`_admin/_backups/fichiers/users/${copies.at(-1)!.name}`)).rejects.toThrow(/Accès refusé/);
    const journaux = await admin.adapter.list('_admin/_journal');
    for (const j of journaux) expect((await admin.adapter.readText(`_admin/_journal/${j.name}`))?.text).not.toMatch(/"hash"/);
  });

  it('refuse l’élévation de droits et les écritures hors du rôle', async () => {
    const { requete, admin } = await installer();
    const p = poste(requete);
    await p.session.ouvrir('paul', 'Equipe-2026');
    const depot = new Depot({ adapter: p.adapter, dossierProjet: '', identite: creerIdentite('paul', 'paul') });
    await expect(
      depot.mutate('users', (d) => ({
        ...d,
        records: d.records.map((u) => (u.login === 'paul' ? { ...u, roles: { '*': 'admin' as const } } : u)),
      })),
    ).rejects.toThrow();
    // Changer la fiche d'un autre compte : refus explicite (plus de fusion silencieuse), luc reste lecteur.
    await expect(
      depot.mutate('users', (d) => ({
        ...d,
        records: d.records.map((u) => (u.login === 'luc' ? { ...u, roles: { '*': 'contributeur' as const } } : u)),
      })),
    ).rejects.toThrow();
    const relus = await lireComptes(admin.adapter);
    expect(relus.ok && relus.utilisateurs.find((u) => u.login === 'luc')?.roles).toEqual({ '*': 'lecteur' });
    await expect(p.adapter.writeText('projets.json', '{}')).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.writeText('_admin/parametres.json', '{}')).rejects.toThrow(/Accès refusé/);
    await p.adapter.writeText('projets/ALPHA/notes.json', '{"ok":true}');

    const l = poste(requete);
    await l.session.ouvrir('luc', 'Lecteur-2026');
    expect((await l.adapter.readText('projets/ALPHA/notes.json'))?.text).toBe('{"ok":true}');
    await expect(l.adapter.writeText('projets/ALPHA/notes.json', '{}')).rejects.toThrow(/Accès refusé/);
  });

  it('journal du socle : complété par toute session, supprimé seulement par un administrateur (RGPD)', async () => {
    const { requete, admin } = await installer();
    await admin.adapter.writeText('projets/ALPHA/_journal/2020-01.ndjson', '{"user":"marie"}\n');
    await admin.adapter.writeText('_admin/_journal/2020-01.ndjson', '{"user":"marie"}\n');
    const p = poste(requete);
    await p.session.ouvrir('paul', 'Equipe-2026');
    await expect(p.adapter.remove('projets/ALPHA/_journal/2020-01.ndjson')).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.remove('_admin/_journal/2020-01.ndjson')).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.remove('projets/ALPHA/_journal')).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.remove('projets/ALPHA')).rejects.toThrow(/Accès refusé/);
    // Ajout permis, réécriture refusée.
    await p.adapter.writeText('projets/ALPHA/_journal/2020-01.ndjson', '{"user":"marie"}\n{"user":"paul"}\n');
    await expect(p.adapter.writeText('projets/ALPHA/_journal/2020-01.ndjson', '')).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.writeText('projets/ALPHA/_journal/2020-01.ndjson', '{"user":"faux"}\n')).rejects.toThrow(/Accès refusé/);
    // Ligne ajoutée au nom d'un autre compte : refusée.
    await expect(
      p.adapter.writeText(
        'projets/ALPHA/_journal/2020-01.ndjson',
        '{"user":"marie"}\n{"user":"paul"}\n{"user":"marie","action":"delete"}\n',
      ),
    ).rejects.toThrow(/Accès refusé/);
    // Copies du fichier des comptes : un compte non administrateur ne les supprime ni ne les réécrit.
    const copies = await admin.adapter.list('_admin/_backups/fichiers/users');
    expect(copies.length).toBeGreaterThan(0);
    await expect(p.adapter.remove('_admin/_backups')).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.remove(`_admin/_backups/fichiers/users/${copies[0]!.name}`)).rejects.toThrow(/Accès refusé/);
    await expect(p.adapter.writeText(`_admin/_backups/fichiers/users/${copies[0]!.name}`, '{}')).rejects.toThrow(/Accès refusé/);
    expect(await admin.adapter.list('_admin/_backups/fichiers/users')).toHaveLength(copies.length);
    expect((await admin.adapter.readText('projets/ALPHA/_journal/2020-01.ndjson'))?.text).toBe('{"user":"marie"}\n{"user":"paul"}\n');
    await admin.adapter.remove('projets/ALPHA/_journal/2020-01.ndjson');
    await admin.adapter.remove('_admin/_journal/2020-01.ndjson');
    expect(await admin.adapter.exists('projets/ALPHA/_journal/2020-01.ndjson')).toBe(false);
    expect(await admin.adapter.exists('_admin/_journal/2020-01.ndjson')).toBe(false);
  });

  it('l’administrateur désactive un compte : sa session ne vaut plus rien', async () => {
    const { requete, admin } = await installer();
    const p = poste(requete);
    await p.session.ouvrir('paul', 'Equipe-2026');
    const depot = new Depot({ adapter: admin.adapter, dossierProjet: '', identite: creerIdentite('marie', 'Marie') });
    await depot.mutate('users', (d) => ({ ...d, records: d.records.map((u) => (u.login === 'paul' ? { ...u, actif: false } : u)) }));
    await expect(p.adapter.readText('projets/ALPHA/projet.json')).rejects.toThrow(/session a expiré/);
    expect(await poste(requete).session.ouvrir('paul', 'Equipe-2026')).toBe(false);
  });
});
