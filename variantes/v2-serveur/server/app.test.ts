// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { construireApp } from './app';
import { ouvrirBase } from './base';
import {
  enInstallation,
  expurgerComptes,
  fusionnerEcritureComptes,
  nettoyerJournalComptes,
  peutEcrire,
  peutLire,
  validationsEnAjoutSeul,
  type Compte,
} from './droits';

const marie: Compte = { login: 'marie', actif: true, roles: { '*': 'admin' }, hash: 'h1', sel: 's1', iterations: 1 };
const paul: Compte = { login: 'paul', actif: true, roles: { '*': 'contributeur', BETA: 'lecteur' }, hash: 'h2', sel: 's2', iterations: 1 };
const lea: Compte = { login: 'lea', actif: true, roles: { ALPHA: 'lecteur' }, hash: 'h3', sel: 's3', iterations: 1 };
const comptes = { collection: 'users', records: [marie, paul] };

describe('droits du serveur V2', () => {
  it('installation tant qu’aucun compte n’existe', () => {
    expect(enInstallation(null)).toBe(true);
    expect(enInstallation({ records: [] })).toBe(true);
    expect(enInstallation(comptes)).toBe(false);
  });

  it('lecture : sans session, comptes et projets seulement ; copies des comptes réservées à l’administrateur', () => {
    expect(peutLire(null, '_admin/users.json', false)).toBe(true);
    expect(peutLire(null, 'projets/ALPHA/projet.json', false)).toBe(false);
    expect(peutLire(paul, 'projets/ALPHA/projet.json', false)).toBe(true);
    // Moindre privilège : un compte sans rôle global ne lit que les projets où il a un rôle.
    expect(peutLire(lea, 'projets/ALPHA/projet.json', false)).toBe(true);
    expect(peutLire(lea, 'projets/BETA/projet.json', false)).toBe(false);
    expect(peutLire(lea, 'projets/BETA/', false)).toBe(false);
    expect(peutLire(lea, 'projets.json', false)).toBe(true);
    expect(peutLire(paul, '_admin/_backups/fichiers/users/x.json', false)).toBe(false);
    expect(peutLire(marie, '_admin/_backups/fichiers/users/x.json', false)).toBe(true);
  });

  it('écriture : rôle par projet, lecteur refusé, administration réservée', () => {
    expect(peutEcrire(paul, 'projets/ALPHA/x.json', false)).toBe(true);
    expect(peutEcrire(paul, 'projets/BETA/x.json', false)).toBe(false);
    expect(peutEcrire(paul, 'projets.json', false)).toBe(false);
    expect(peutEcrire(paul, '_admin/parametres.json', false)).toBe(false);
    expect(peutEcrire(paul, '_admin/_locks/users.lock', false)).toBe(true);
    expect(peutEcrire(paul, 'autre.json', false)).toBe(false);
    expect(peutEcrire(null, 'projets/ALPHA/x.json', false)).toBe(false);
    expect(peutEcrire(null, 'projets/ALPHA/x.json', true)).toBe(true);
    expect(peutEcrire({ ...paul, actif: false }, 'projets/ALPHA/x.json', false)).toBe(false);
  });

  it('validations qualité (v21) : dossier _qualite/ écrit par l’administrateur et le rôle global qualite, jamais ses données de projet', () => {
    const qualite: Compte = { login: 'q', actif: true, roles: { '*': 'qualite' } };
    const qualiteAlpha: Compte = { login: 'qa', actif: true, roles: { ALPHA: 'qualite' } };
    for (const chemin of ['_qualite/validations.json', '_qualite/_locks/validationsQualite.lock', '_qualite/_journal/2026-12.ndjson']) {
      expect(peutEcrire(qualite, chemin, false)).toBe(true);
      expect(peutEcrire(marie, chemin, false)).toBe(true);
      expect(peutEcrire(paul, chemin, false)).toBe(false);
      expect(peutEcrire(qualiteAlpha, chemin, false)).toBe(false);
    }
    expect(peutEcrire(qualite, 'projets/ALPHA/x.json', false)).toBe(false);
    expect(peutEcrire(qualiteAlpha, 'projets/ALPHA/x.json', false)).toBe(false);
    expect(peutEcrire(qualite, '_admin/parametres.json', false)).toBe(false);
    expect(peutEcrire(qualite, 'projets.json', false)).toBe(false);
    expect(peutEcrire({ ...qualite, actif: false }, '_qualite/validations.json', false)).toBe(false);
    expect(peutLire(paul, '_qualite/validations.json', false)).toBe(true);
  });

  it('rôle qualité (v22.2) : ne lit pas les données des projets, seulement les fichiers communs', () => {
    const qualite: Compte = { login: 'q', actif: true, roles: { '*': 'qualite' } };
    const qualiteAlpha: Compte = { login: 'qa', actif: true, roles: { ALPHA: 'qualite' } };
    const mixte: Compte = { login: 'qm', actif: true, roles: { '*': 'qualite', ALPHA: 'contributeur' } };
    expect(peutLire(qualite, 'projets/ALPHA/projet.json', false)).toBe(false);
    expect(peutLire(qualite, 'projets/ALPHA/', false)).toBe(false);
    expect(peutLire(qualiteAlpha, 'projets/ALPHA/projet.json', false)).toBe(false);
    expect(peutLire(qualite, '_qualite/validations.json', false)).toBe(true);
    expect(peutLire(qualite, 'projets.json', false)).toBe(true);
    expect(peutLire(qualite, '_admin/users.json', false)).toBe(true);
    // Un rôle propre au projet l'emporte sur le rôle global.
    expect(peutLire(mixte, 'projets/ALPHA/projet.json', false)).toBe(true);
    expect(peutLire(mixte, 'projets/BETA/projet.json', false)).toBe(false);
    // Un code projet ne lit jamais une propriété héritée de l'objet des rôles.
    expect(peutLire(lea, 'projets/constructor/x.json', false)).toBe(false);
    expect(peutEcrire(lea, 'projets/toString/x.json', false)).toBe(false);
  });

  it('validations qualité en ajout seul pour un non-administrateur', () => {
    const f = (records: object[]) => JSON.stringify({ collection: 'validationsQualite', records });
    const a = { id: 'VQ-001', reponse: 'non', le: '2026-12-01' };
    const b = { id: 'VQ-002', reponse: 'oui', le: '2026-12-02' };
    expect(validationsEnAjoutSeul(null, f([a]))).toBe(true);
    expect(validationsEnAjoutSeul(f([a]), f([a, b]))).toBe(true);
    expect(validationsEnAjoutSeul(f([a]), f([{ le: '2026-12-01', reponse: 'non', id: 'VQ-001' }, b]))).toBe(true);
    expect(validationsEnAjoutSeul(f([a, b]), f([b]))).toBe(false);
    expect(validationsEnAjoutSeul(f([a]), f([{ ...a, reponse: 'oui' }]))).toBe(false);
    expect(validationsEnAjoutSeul(f([a]), 'pas du json')).toBe(false);
    expect(validationsEnAjoutSeul(f([a]), '{"records":{}}')).toBe(false);
  });

  it('comptes : seule la fiche du compte change, jamais ses rôles ni son statut', () => {
    const ecrire = (records: Compte[]) => fusionnerEcritureComptes(paul, comptes, JSON.stringify({ ...comptes, records }));
    const masques = (c: Compte) => ({ ...c, hash: 'masque', sel: 'masque' });
    const r = ecrire([masques(marie), { ...paul, hash: 'nouveau' }]);
    expect(JSON.parse(r!).records).toEqual([marie, { ...paul, hash: 'nouveau' }]);
    expect(ecrire([masques(marie), { ...paul, roles: { '*': 'admin' } }])).toBeNull();
    expect(ecrire([masques(marie), { ...paul, actif: false }])).toBeNull();
    expect(ecrire([masques(marie)])).toBeNull();
    expect(ecrire([masques(marie), paul, { ...paul, login: 'intrus' }])).toBeNull();
    expect(fusionnerEcritureComptes(null, comptes, JSON.stringify(comptes))).toBeNull();
    expect(fusionnerEcritureComptes(paul, comptes, 'pas du json')).toBeNull();
    expect(fusionnerEcritureComptes(marie, comptes, 'libre')).toBe('libre');
  });

  it('empreintes masquées sauf la sienne ; journal sans empreintes', () => {
    const vu = JSON.parse(expurgerComptes(JSON.stringify(comptes), paul)) as { records: Compte[] };
    expect(vu.records[0]).toMatchObject({ hash: 'masque', sel: 'masque', iterations: 1 });
    expect(vu.records[1]?.hash).toBe('h2');
    expect(expurgerComptes('texte', marie)).toBe('texte');
    const journal = nettoyerJournalComptes(`${JSON.stringify({ avant: marie, apres: { ...marie, hash: 'h3' } })}\nligne libre\n`);
    expect(journal).not.toContain('"hash"');
    expect(journal).toContain('ligne libre');
  });
});

describe('routes du serveur V2', () => {
  it('santé, chemins invalides, session expirée', async () => {
    let maintenant = 1_000;
    const app = await construireApp({ db: ouvrirBase(':memory:'), horloge: () => maintenant, dureeSession: 100 });
    expect((await app.inject('/api/sante')).json()).toEqual({ ok: true, installation: true });
    expect((await app.inject('/api/fichiers?chemin=../x')).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/fichiers?chemin=' })).statusCode).toBe(400);
    const { jeton } = (await app.inject({ method: 'POST', url: '/api/session/installation' })).json<{ jeton: string }>();
    const auth = { authorization: `Bearer ${jeton}` };
    const corps = { 'content-type': 'application/octet-stream' };
    const users = JSON.stringify({ records: [{ ...marie, hash: 'x' }] });
    expect(
      (await app.inject({ method: 'PUT', url: '/api/fichiers?chemin=_admin/users.json', headers: { ...auth, ...corps }, payload: users }))
        .statusCode,
    ).toBe(200);
    expect((await app.inject({ url: '/api/session', headers: auth })).json()).toEqual({ ouverte: true });
    expect((await app.inject({ url: '/api/dossiers?chemin=', headers: auth })).statusCode).toBe(200);
    maintenant += 1_000;
    expect((await app.inject({ url: '/api/session', headers: auth })).json()).toEqual({ ouverte: false });
    expect((await app.inject({ url: '/api/dossiers?chemin=' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/session/installation' })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/session', payload: { login: 'marie', motDePasse: 'x' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'DELETE', url: '/api/session', headers: auth })).json()).toEqual({ ok: true });
    await app.close();
  });

  it('en-têtes de sécurité ; 5 échecs de connexion → 30 s d’attente', async () => {
    let maintenant = 1_000;
    const app = await construireApp({ db: ouvrirBase(':memory:'), horloge: () => maintenant });
    const sante = await app.inject('/api/sante');
    expect(sante.headers['x-content-type-options']).toBe('nosniff');
    expect(sante.headers['content-security-policy']).toBe("frame-ancestors 'none'");
    const essai = () => app.inject({ method: 'POST', url: '/api/session', payload: { login: 'marie', motDePasse: 'x' } });
    for (let i = 0; i < 5; i++) expect((await essai()).statusCode).toBe(401);
    const bloque = await essai();
    expect(bloque.statusCode).toBe(429);
    expect(bloque.headers['retry-after']).toBe('30');
    maintenant += 30_001;
    expect((await essai()).statusCode).toBe(401);
    await app.close();
  });
});
