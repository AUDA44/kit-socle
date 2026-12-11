import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import type { Utilisateur } from '@core/domain/types';
import { magasinMemoire } from '@core/storage/handleStore';
import { initialiserDossier } from '@core/storage/initialisation';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import { hacherMotDePasse, verifierMotDePasse } from './crypto';
import { MESSAGE_ECHEC_CONNEXION } from './domain/comptes';
import {
  authentifier,
  changerMotDePasse,
  cleJeton,
  compteDuJeton,
  ComptesDejaCreesError,
  CompteIntrouvableError,
  creerPremierAdministrateur,
  DUREE_RESTER_CONNECTE_MS,
  effacerJeton,
  enregistrerJeton,
  lireComptes,
  lireJeton,
  nouveauJeton,
  noterConnexion,
  type StockageJetons,
} from './session';

const H = '2026-10-19T08:00:00.000Z';
const T0 = Date.parse(H);
const RAPIDE = { iterations: 1000, horloge: () => T0 };

async function dossierInitialise(): Promise<MemoryAdapter> {
  const a = new MemoryAdapter({ horloge: () => T0 });
  await initialiserDossier(a, { code: 'DEMO-2026', nom: 'Projet de démonstration' }, H);
  return a;
}

async function compte(login: string, mdp: string, extra: Partial<Utilisateur> = {}): Promise<Utilisateur> {
  return {
    login,
    personneId: null,
    nom: login,
    actif: true,
    ...(await hacherMotDePasse(mdp, { iterations: 1000 })),
    doitChangerMotDePasse: false,
    roles: { '*': 'contributeur' },
    derniereConnexion: null,
    ...extra,
  };
}

function stockageOnglet(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { donnees: Map<string, string> } {
  const donnees = new Map<string, string>();
  return {
    donnees,
    getItem: (c) => donnees.get(c) ?? null,
    setItem: (c, v) => void donnees.set(c, v),
    removeItem: (c) => void donnees.delete(c),
  };
}

describe('lireComptes', () => {
  it('dossier initialisé : aucun compte, un projet', async () => {
    const lu = await lireComptes(await dossierInitialise());
    expect(lu).toEqual({ ok: true, utilisateurs: [], projets: [expect.objectContaining({ code: 'DEMO-2026', actif: true })] });
  });
  it('fichiers absents : vides', async () => {
    expect(await lireComptes(new MemoryAdapter())).toEqual({ ok: true, utilisateurs: [], projets: [] });
  });
  it('users.json ou projets.json illisible : signalé, jamais écrasé', async () => {
    const a = await dossierInitialise();
    await a.writeText('_admin/users.json', '{ cassé');
    const lu = await lireComptes(a);
    expect(lu).toMatchObject({ ok: false, cle: 'users', fichier: '_admin/users.json' });
    expect((await a.readText('_admin/users.json'))?.text).toBe('{ cassé');
    const b = await dossierInitialise();
    await b.writeText('projets.json', '{}');
    expect(await lireComptes(b)).toMatchObject({ ok: false, cle: 'projets', fichier: 'projets.json' });
  });
});

describe('authentifier', () => {
  it('accepte le bon mot de passe, identifiant normalisé', async () => {
    const u = await compte('hugo.martin', 'Secret2026');
    expect(await authentifier([u], '  Hugo.Martin ', 'Secret2026')).toEqual({ ok: true, utilisateur: u });
  });
  it('message neutre : identifiant inconnu, mauvais mot de passe ou compte désactivé', async () => {
    const actif = await compte('hugo.martin', 'Secret2026');
    const inactif = await compte('ancien', 'Secret2026', { actif: false });
    const attendu = { ok: false, message: MESSAGE_ECHEC_CONNEXION };
    expect(await authentifier([actif, inactif], 'hugo.martin', 'mauvais1')).toEqual(attendu);
    expect(await authentifier([actif, inactif], 'inconnu', 'Secret2026')).toEqual(attendu);
    expect(await authentifier([actif, inactif], 'ancien', 'Secret2026')).toEqual(attendu);
    expect(MESSAGE_ECHEC_CONNEXION).toBe('Identifiant ou mot de passe incorrect.');
  }, 20_000);
});

describe('jeton de session', () => {
  const stockage = (): StockageJetons & { onglet: ReturnType<typeof stockageOnglet> } => ({
    onglet: stockageOnglet(),
    poste: magasinMemoire(),
  });

  it('sans « Rester connecté » : onglet seulement', async () => {
    const s = stockage();
    const j = nouveauJeton('hugo', 'Application', false, T0);
    expect(j.expire).toBeNull();
    expect(Object.keys(j).sort()).toEqual(['dossier', 'expire', 'login', 'versionAuthentification']);
    await enregistrerJeton(s, j);
    expect(s.onglet.donnees.has(cleJeton('Application'))).toBe(true);
    expect(await s.poste.lire(cleJeton('Application'))).toBeUndefined();
    expect(await lireJeton(s, 'Application', T0 + 10 * DUREE_RESTER_CONNECTE_MS)).toEqual(j);
  });

  it('« Rester connecté » : 72 h sur le poste, puis expiré et effacé', async () => {
    const s = stockage();
    const j = nouveauJeton('hugo', 'Application', true, T0);
    expect(j.expire).toBe(T0 + 72 * 3600 * 1000);
    await enregistrerJeton(s, j);
    s.onglet.donnees.clear(); // nouvel onglet
    expect(await lireJeton(s, 'Application', T0 + DUREE_RESTER_CONNECTE_MS - 1)).toEqual(j);
    expect(await lireJeton(s, 'Application', T0 + DUREE_RESTER_CONNECTE_MS)).toBeNull();
    expect(await s.poste.lire(cleJeton('Application'))).toBeUndefined();
  });

  it('passe un week-end sans prolonger les 72 h lors des reconnexions', async () => {
    const s = stockage();
    const vendredi = Date.parse('2026-10-23T17:00:00+02:00');
    const lundiMatin = Date.parse('2026-10-26T08:00:00+01:00');
    const j = nouveauJeton('hugo', 'Application', true, vendredi);
    await enregistrerJeton(s, j);
    s.onglet.donnees.clear();
    expect(await lireJeton(s, 'Application', lundiMatin)).toEqual(j);
    expect(await s.poste.lire(cleJeton('Application'))).toEqual(j);
    expect(await lireJeton(s, 'Application', vendredi + 72 * 3600 * 1000)).toBeNull();
    expect(await lireJeton(s, 'Application', vendredi + 7 * 24 * 3600 * 1000)).toBeNull();
  });

  it('les jetons de deux racines homonymes sont indépendants', async () => {
    const s = stockage();
    const premier = nouveauJeton('hugo', 'racine-A', true, T0);
    const second = nouveauJeton('hugo', 'racine-B', true, T0);
    await enregistrerJeton(s, premier);
    await enregistrerJeton(s, second);

    expect(await lireJeton(s, 'racine-A', T0)).toEqual(premier);
    expect(await lireJeton(s, 'racine-B', T0)).toEqual(second);
  });

  it('un jeton ne vaut que pour son dossier ; illisible : ignoré', async () => {
    const s = stockage();
    await enregistrerJeton(s, nouveauJeton('hugo', 'Application', true, T0));
    expect(await lireJeton(s, 'Autre dossier', T0)).toBeNull();
    expect(s.onglet.donnees.size).toBe(1);
    await s.poste.supprimer(cleJeton('Application'));
    s.onglet.donnees.set(cleJeton('Application'), '{pas du json');
    expect(await lireJeton(s, 'Application', T0)).toBeNull();
  });

  it('effacerJeton vide l’onglet et le poste', async () => {
    const s = stockage();
    await enregistrerJeton(s, nouveauJeton('hugo', 'Application', true, T0));
    await effacerJeton(s, 'Application');
    expect(s.onglet.donnees.size).toBe(0);
    expect(await s.poste.lire(cleJeton('Application'))).toBeUndefined();
  });

  it('compteDuJeton : compte actif seulement', async () => {
    const actif = await compte('hugo', 'Secret2026');
    const inactif = await compte('ancien', 'Secret2026', { actif: false });
    expect(compteDuJeton([actif, inactif], nouveauJeton('hugo', 'P', false, T0))).toBe(actif);
    expect(compteDuJeton([actif, inactif], nouveauJeton('ancien', 'P', false, T0))).toBeNull();
    expect(compteDuJeton([actif], nouveauJeton('supprime', 'P', false, T0))).toBeNull();
    expect(compteDuJeton([actif], null)).toBeNull();
  });

  it('invalide le jeton émis avant un changement de mot de passe', async () => {
    const avant = await compte('hugo', 'Secret2026', { versionAuthentification: 'auth-2' });
    const jetonAncien = nouveauJeton('hugo', 'P', true, T0, 'auth-1');
    const jetonNouveau = nouveauJeton('hugo', 'P', true, T0, 'auth-2');

    expect(compteDuJeton([avant], jetonAncien)).toBeNull();
    expect(compteDuJeton([avant], jetonNouveau)).toBe(avant);
  });
});

describe('écritures des comptes', () => {
  it('premier administrateur : admin sur tous les projets, écrit par le dépôt (copie, journal)', async () => {
    const a = await dossierInitialise();
    const { administrateur: admin, compteSecours } = await creerPremierAdministrateur(
      a,
      { nom: ' Claire Dubois ', login: ' Claire.Dubois ', motDePasse: 'Secret2026' },
      RAPIDE,
    );
    expect(admin).toMatchObject({ login: 'claire.dubois', nom: 'Claire Dubois', roles: { '*': 'admin' }, actif: true });
    expect(admin.derniereConnexion).toBe(H);
    const lu = await lireComptes(a);
    expect(lu.ok && lu.utilisateurs).toEqual([admin, compteSecours.utilisateur]);
    expect(await verifierMotDePasse('Secret2026', admin)).toBe(true);
    expect(compteSecours).toMatchObject({
      login: 'admin.reel',
      utilisateur: { nom: 'Administrateur de secours', actif: true, doitChangerMotDePasse: true, roles: { '*': 'admin' } },
    });
    expect(compteSecours.motDePasseTemporaire).toMatch(/^([A-HJ-NP-Z][a-km-np-z][2-9]-){2}[A-HJ-NP-Z][a-km-np-z][2-9]$/);
    expect(await verifierMotDePasse(compteSecours.motDePasseTemporaire, compteSecours.utilisateur)).toBe(true);
    expect(await verifierMotDePasse('Secret2026', compteSecours.utilisateur)).toBe(false);
    const fichiers = Object.keys(a.instantane());
    expect(fichiers.some((f) => f.startsWith('_admin/_backups/fichiers/users/'))).toBe(true);
    expect(fichiers.some((f) => f.startsWith('_admin/_journal/'))).toBe(true);
    expect(JSON.parse(a.instantane()['_admin/users.json'] ?? '{}')).toMatchObject({ collection: 'users', version: 1 });
    expect(a.instantane()['_admin/users.json']).not.toContain(compteSecours.motDePasseTemporaire);
  });

  it('premier administrateur : refusé si un compte existe déjà', async () => {
    const a = await dossierInitialise();
    await creerPremierAdministrateur(a, { nom: 'A', login: 'a', motDePasse: 'Secret2026' }, RAPIDE);
    await expect(creerPremierAdministrateur(a, { nom: 'B', login: 'b', motDePasse: 'Secret2026' }, RAPIDE)).rejects.toBeInstanceOf(
      ComptesDejaCreesError,
    );
    const lu = await lireComptes(a);
    expect(lu.ok && lu.utilisateurs.map((u) => u.login)).toEqual(['a', 'admin.reel']);
  });

  it('réserve admin.reel au compte de secours sans écrire de compte principal homonyme', async () => {
    const a = await dossierInitialise();
    await expect(creerPremierAdministrateur(a, { nom: 'Admin', login: ' Admin.Reel ', motDePasse: 'Secret2026' }, RAPIDE)).rejects.toThrow(
      /réservé/,
    );
    const lu = await lireComptes(a);
    expect(lu.ok && lu.utilisateurs).toEqual([]);
  });

  it('le secret de secours et son sel sont propres à chaque dossier', async () => {
    const a = await dossierInitialise();
    const b = await dossierInitialise();
    const premier = await creerPremierAdministrateur(a, { nom: 'A', login: 'a', motDePasse: 'Secret2026' }, RAPIDE);
    const second = await creerPremierAdministrateur(b, { nom: 'B', login: 'b', motDePasse: 'Secret2026' }, RAPIDE);
    expect(premier.compteSecours.motDePasseTemporaire).not.toBe(second.compteSecours.motDePasseTemporaire);
    expect(premier.compteSecours.utilisateur.sel).not.toBe(second.compteSecours.utilisateur.sel);
    expect(await verifierMotDePasse(premier.compteSecours.motDePasseTemporaire, second.compteSecours.utilisateur)).toBe(false);
  });

  it('changement de mot de passe : sel neuf, fin du mot de passe temporaire', async () => {
    const a = await dossierInitialise();
    const { administrateur: admin } = await creerPremierAdministrateur(a, { nom: 'A', login: 'a', motDePasse: 'Secret2026' }, RAPIDE);
    const maj = await changerMotDePasse(a, admin, 'Nouveau2027', RAPIDE);
    expect(maj.sel).not.toBe(admin.sel);
    expect(maj.doitChangerMotDePasse).toBe(false);
    expect(maj.versionAuthentification).not.toBe(admin.versionAuthentification);
    expect(await verifierMotDePasse('Nouveau2027', maj)).toBe(true);
    expect(await verifierMotDePasse('Secret2026', maj)).toBe(false);
    // Le journal des comptes (lisible par tout compte connecté en V2 et V3) ne contient aucune empreinte.
    const journal = (await a.readText('_admin/_journal/2026-10.ndjson'))?.text ?? '';
    expect(journal).toContain('"login":"a"');
    expect(journal).not.toMatch(/"(hash|sel|iterations|versionAuthentification)"/);
    await expect(changerMotDePasse(a, { login: 'inconnu', nom: 'X' }, 'Nouveau2027', RAPIDE)).rejects.toBeInstanceOf(
      CompteIntrouvableError,
    );
  });

  it('noterConnexion met à jour la date de dernière connexion', async () => {
    const a = await dossierInitialise();
    const { administrateur: admin } = await creerPremierAdministrateur(a, { nom: 'A', login: 'a', motDePasse: 'Secret2026' }, RAPIDE);
    await noterConnexion(a, admin, { horloge: () => T0 + 60_000 });
    const lu = await lireComptes(a);
    expect(lu.ok && lu.utilisateurs[0]?.derniereConnexion).toBe('2026-10-19T08:01:00.000Z');
  });
});
