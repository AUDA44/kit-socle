import { describe, expect, it } from 'vitest';
import type { Utilisateur } from '@core/domain/types';
import { appliquerActionComptes, comptesPurgeables, personnesReferencees, projetsDuCompte, retirerProjet } from './gestionUtilisateurs';

const projets = [
  { code: 'P1', nom: 'Projet 1', actif: true },
  { code: 'P2', nom: 'Projet 2', actif: false },
];
const utilisateur = (login: string, roles: Utilisateur['roles']): Utilisateur => ({
  login,
  roles,
  nom: login,
  actif: true,
  personneId: `p_${login}`,
  hash: 'hash',
  sel: 'sel',
  iterations: 1000,
  doitChangerMotDePasse: false,
  derniereConnexion: null,
});
const admin = utilisateur('admin', { '*': 'admin' });
const cible = utilisateur('cible', { P1: 'lecteur', P2: 'contributeur' });

describe('gestion groupée des comptes', () => {
  it('affecte un rôle sur le seul projet courant et conserve les profils et secrets', () => {
    const apres = appliquerActionComptes([admin, cible], projets, 'admin', 'P1', ['cible'], { type: 'role', role: 'contributeur' });
    expect(apres[1]).toEqual({ ...cible, roles: { P1: 'contributeur', P2: 'contributeur' } });
    expect(cible.roles.P1).toBe('lecteur');
  });
  it('retire un accès global sans retirer les autres accès existants et conserve les liens historiques', () => {
    const global = { ...cible, roles: { '*': 'lecteur' as const } };
    const apres = retirerProjet(global, 'P1', projets);
    expect(apres.roles).toEqual({ P2: 'lecteur' });
    expect(apres.profilsProjet?.P2?.personneId).toBe(cible.personneId);
    expect(apres.personneId).toBeNull();
    expect(projetsDuCompte(global, projets)).toEqual(['P1', 'P2']);
  });
  it('exige un administrateur de tous les projets, même archivés, pour supprimer ou désactiver', () => {
    const local = utilisateur('local', { P1: 'admin' });
    for (const type of ['supprimer', 'desactiver', 'activer'] as const) {
      expect(() => appliquerActionComptes([local, cible], projets, 'local', 'P1', ['cible'], { type })).toThrow('tous les projets');
    }
    expect(() =>
      appliquerActionComptes([local, { ...cible, roles: { '*': 'lecteur' } }], projets, 'local', 'P1', ['cible'], { type: 'supprimer' }),
    ).toThrow('global');
  });
  it('interdit son propre compte et la suppression du dernier administrateur de chaque projet', () => {
    expect(() => appliquerActionComptes([admin], projets, 'admin', 'P1', ['admin'], { type: 'supprimer' })).toThrow('propre compte');
    const local = utilisateur('local', { P1: 'admin' });
    const autre = utilisateur('autre', { P1: 'admin', P2: 'admin' });
    expect(() => appliquerActionComptes([local, autre], projets, 'local', 'P1', ['autre'], { type: 'retirer' })).not.toThrow();
    const secondaire = utilisateur('secondaire', { P1: 'admin', P2: 'lecteur' });
    expect(() =>
      appliquerActionComptes([admin, secondaire], projets, 'secondaire', 'P1', ['admin'], { type: 'role', role: 'lecteur' }),
    ).not.toThrow();
    // L'administrateur global reste administrateur des autres projets, seul P1 est modifié.
    const exclusif = utilisateur('exclusif', { P2: 'admin' });
    expect(() => appliquerActionComptes([admin, exclusif], projets, 'admin', 'P1', ['exclusif'], { type: 'supprimer' })).not.toThrow();
    const adminLocal = utilisateur('adminLocal', { P1: 'admin', P2: 'admin' });
    const seulGlobal = utilisateur('seulGlobal', { '*': 'admin' });
    expect(() =>
      appliquerActionComptes(
        [adminLocal, seulGlobal],
        [...projets, { code: 'P3', nom: 'P3', actif: true }],
        'adminLocal',
        'P1',
        ['seulGlobal'],
        { type: 'supprimer' },
      ),
    ).toThrow();
  });
  it('refuse un lot vide, un compte absent ou un acteur non administrateur', () => {
    expect(() => appliquerActionComptes([admin, cible], projets, 'admin', 'P1', [], { type: 'supprimer' })).toThrow('Sélectionnez');
    expect(() => appliquerActionComptes([admin], projets, 'admin', 'P1', ['absent'], { type: 'supprimer' })).toThrow('existe plus');
    expect(() => appliquerActionComptes([admin, cible], projets, 'cible', 'P1', ['admin'], { type: 'supprimer' })).toThrow(
      'administrateur actif',
    );
  });
  it('protège tous les administrateurs à la purge, même inactifs ou d’un autre projet', () => {
    expect(
      comptesPurgeables([admin, cible, { ...utilisateur('autre', { P1: 'lecteur', P2: 'admin' }), actif: false }], 'admin', 'P1'),
    ).toEqual(['cible']);
    expect([...personnesReferencees([{ assignes: ['p_a'], nested: { personneId: 'p_b' } }], new Set(['p_a', 'p_b', 'p_c']))]).toEqual([
      'p_a',
      'p_b',
    ]);
  });
});
