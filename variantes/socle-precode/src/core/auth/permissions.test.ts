import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import type { Role } from '@core/domain/types';
import { construireRegistre, registreActif } from '@core/registry';
import { creerRegistre } from '@modules/index';
import { ROLES } from './domain/comptes';
import { droitDeRoute, matriceDroits, peut, roleAutorise, routeAutorisee, type CompteAutorise } from './permissions';

const R = { admin: 'admin', gestionnaire: 'gestionnaire', contributeur: 'contributeur', lecteur: 'lecteur' } as const;

/** Matrice des droits du socle et du module d'administration : droit → rôles autorisés. */
const SPEC_8: Record<string, readonly Role[]> = {
  'donnees.verrous': [R.admin, R.gestionnaire],
  'donnees.restaurer': [R.admin, R.gestionnaire],
  'admin.apparence': [R.admin],
  'admin.utilisateurs': [R.admin],
  'admin.projets': [R.admin],
  'admin.editeur-json': [R.admin],
  'listes.consulter': [R.admin, R.gestionnaire, R.contributeur, R.lecteur],
  'listes.modifier': [R.admin, R.gestionnaire],
};

const compte = (roles: Record<string, Role>, extra: Partial<CompteAutorise> = {}): CompteAutorise => ({
  actif: true,
  roles,
  personneId: null,
  ...extra,
});

describe('matrice des droits (SPEC §8)', () => {
  it('les droits déclarés par le socle et les modules sont exactement ceux de la SPEC', () => {
    // Les droits des modules optionnels (choix du cadrage, ex. D8 « qualite ») s'ajoutent à la SPEC du socle.
    const optionnels = new Set(['qualite.consulter', 'qualite.valider']);
    expect([...matriceDroits().keys()].filter((d) => !optionnels.has(d)).sort()).toEqual(Object.keys(SPEC_8).sort());
  });

  for (const [droit, roles] of Object.entries(SPEC_8)) {
    for (const role of ROLES) {
      const attendu = roles.includes(role);
      it(`${role} ${attendu ? 'peut' : 'ne peut pas'} « ${droit} »`, () => {
        expect(roleAutorise(role, droit)).toBe(attendu);
        expect(peut(compte({ '*': role }), 'DEMO-2026', droit)).toBe(attendu);
      });
    }
  }

  it('un droit inconnu (module inactif) est refusé, même à l’administrateur', () => {
    expect(roleAutorise('admin', 'inconnu.droit')).toBe(false);
    expect(peut(compte({ '*': 'admin' }), 'DEMO-2026', 'inconnu.droit')).toBe(false);
  });
});

describe('peut : rôle par projet', () => {
  it('pas de compte, compte inactif ou aucun rôle sur le projet : rien n’est permis', () => {
    expect(peut(null, 'DEMO-2026', 'donnees.verrous')).toBe(false);
    expect(peut(compte({ '*': 'admin' }, { actif: false }), 'DEMO-2026', 'donnees.verrous')).toBe(false);
    expect(peut(compte({ AUTRE: 'admin' }), 'DEMO-2026', 'donnees.verrous')).toBe(false);
  });

  it('le rôle propre au projet prime sur « * »', () => {
    const u = compte({ '*': 'lecteur', 'DEMO-2026': 'gestionnaire' });
    expect(peut(u, 'DEMO-2026', 'donnees.verrous')).toBe(true);
    expect(peut(u, 'AUTRE', 'donnees.verrous')).toBe(false);
  });

  it('lecteur : aucun droit d’écriture, consultation des listes seulement', () => {
    const u = compte({ '*': 'lecteur' }, { personneId: 'P-1' });
    // Droits de consultation (lecteur compris dans la SPEC) mis à part : listes.consulter, <module>.lire.
    for (const droit of Object.keys(SPEC_8).filter((id) => !SPEC_8[id]!.includes(R.lecteur))) {
      expect(peut(u, 'DEMO-2026', droit)).toBe(false);
      expect(peut(u, 'DEMO-2026', droit, { personnes: ['P-1'] })).toBe(false);
    }
    expect(peut(u, 'DEMO-2026', 'listes.consulter')).toBe(true);
  });
});

describe('peut : ses objets (droit « propriétaire »)', () => {
  // Droit « propriétaire » d'un module d'exemple : la personne liée au compte modifie ses demandes, pas celles des autres.
  const registre = construireRegistre([
    ...creerRegistre().modules,
    {
      id: 'exemple',
      nom: 'Exemple',
      routes: [],
      menu: [],
      collections: [],
      droits: [{ id: 'demandes.modifier', libelle: 'Modifier les demandes', roles: ['admin', 'gestionnaire'], proprietaire: true }],
    },
  ]);
  const equipe = compte({ '*': 'contributeur' }, { personneId: 'P-7' });
  const lecteur = compte({ '*': 'lecteur' }, { personneId: 'P-7' });

  it('une personne de l’équipe modifie ses objets, pas ceux des autres ; un lecteur reste en lecture seule', () => {
    expect(peut(equipe, 'DEMO-2026', 'demandes.modifier', undefined, registre)).toBe(false);
    expect(peut(equipe, 'DEMO-2026', 'demandes.modifier', { personnes: ['P-7'] }, registre)).toBe(true);
    expect(peut(equipe, 'DEMO-2026', 'demandes.modifier', { personnes: ['P-8'] }, registre)).toBe(false);
    expect(peut(equipe, 'DEMO-2026', 'demandes.modifier', { personnes: ['P-7', 'P-8'] }, registre)).toBe(true);
    expect(peut(lecteur, 'DEMO-2026', 'demandes.modifier', { personnes: ['P-7'] }, registre)).toBe(false);
  });

  it('l’exception ne vaut que pour les droits « propriétaire » et un compte lié à une personne', () => {
    expect(peut(equipe, 'DEMO-2026', 'donnees.verrous', { personnes: ['P-7'] }, registre)).toBe(false);
    const sansPersonne = compte({ '*': 'contributeur' });
    expect(peut(sansPersonne, 'DEMO-2026', 'demandes.modifier', { personnes: [null] }, registre)).toBe(false);
  });

  it('utilise le lien annuaire propre au projet quand un profil projet existe', () => {
    const multiProjet = compte(
      { '*': 'contributeur' },
      {
        personneId: 'P-ancien',
        profilsProjet: {
          'DEMO-2026': { personneId: 'P-DEMO', email: null },
          AUTRE: { personneId: 'P-AUTRE', email: null },
        },
      },
    );
    expect(peut(multiProjet, 'DEMO-2026', 'demandes.modifier', { personnes: ['P-DEMO'] }, registre)).toBe(true);
    expect(peut(multiProjet, 'DEMO-2026', 'demandes.modifier', { personnes: ['P-AUTRE'] }, registre)).toBe(false);
    expect(peut(multiProjet, 'AUTRE', 'demandes.modifier', { personnes: ['P-AUTRE'] }, registre)).toBe(true);
    expect(peut(multiProjet, 'NON_LIE', 'demandes.modifier', { personnes: ['P-ancien'] }, registre)).toBe(false);
  });

  it('le socle ne déclare aucun droit « propriétaire » : ce sont les modules qui en ont besoin', () => {
    expect(registreActif().droits.filter((d) => d.proprietaire)).toEqual([]);
  });
});

describe('routes protégées', () => {
  it('l’administration exige son droit ; les autres écrans sont consultables par tous', () => {
    expect(droitDeRoute('admin')).toBe('admin.utilisateurs');
    expect(droitDeRoute('accueil')).toBeUndefined();
    const lecteur = compte({ '*': 'lecteur' });
    const chef = compte({ '*': 'gestionnaire' });
    const admin = compte({ '*': 'admin' });
    expect(routeAutorisee(lecteur, 'DEMO-2026', 'admin')).toBe(false);
    expect(routeAutorisee(chef, 'DEMO-2026', 'admin')).toBe(false);
    expect(routeAutorisee(admin, 'DEMO-2026', 'admin')).toBe(true);
    for (const r of registreActif().routes.filter((r) => !r.droit)) {
      expect(routeAutorisee(lecteur, 'DEMO-2026', r.nom)).toBe(true);
    }
  });
});
