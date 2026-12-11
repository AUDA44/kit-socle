/**
 * Comptes de la démonstration, un par rôle. Les empreintes PBKDF2 (600 000 itérations) sont
 * précalculées : l'ouverture de la démonstration ne hache rien.
 */
import type { Role, Utilisateur } from '@core/domain/types';

export const MOT_DE_PASSE_DEMO = 'demo2026';
export const MOT_DE_PASSE_ADMIN_DEMO = '$$admin.demo$$';
export const LOGIN_ADMIN_DEMO = 'admin.demo';

interface CompteDemo {
  login: string;
  nom: string;
  role: Role;
  sel: string;
  hash: string;
}

const COMPTES: readonly CompteDemo[] = [
  {
    login: LOGIN_ADMIN_DEMO,
    nom: 'Admin Démo',
    role: 'admin',
    sel: 'wkVwxVO3tTdIj7zIuaipVw==',
    hash: 'jc8GJ9wIAmn8iMN91vpWz1JELpJXQETj7vLaOuRkxhc=',
  },
  {
    login: 'gestionnaire.demo',
    nom: 'Gestionnaire Démo',
    role: 'gestionnaire',
    sel: 'X6M5/xU0ZYaelMdK1+JylA==',
    hash: 'GQ7ogxeEG8/4f+MWelaTj3J1H7WrKOAngDF7tsDCHws=',
  },
  {
    login: 'contributeur.demo',
    nom: 'Contributeur Démo',
    role: 'contributeur',
    sel: 'FDRqmceBIwIir+SgTMcgyw==',
    hash: 'IkOQuSHMhK28W+E8viJQFXqyDqbMGbU12y2v7uOnM0w=',
  },
  {
    login: 'lecteur.demo',
    nom: 'Lecteur Démo',
    role: 'lecteur',
    sel: 'SkAmTHkMM0h8VnFhGADCHg==',
    hash: 'I9n8T5ybmOUopbttR73HLGVNajDId7qeBec9bDyeYzU=',
  },
];

/** Comptes affichés sur l'écran de connexion de la démonstration. */
export const COMPTES_DEMO: readonly Pick<CompteDemo, 'login' | 'nom' | 'role'>[] = COMPTES.map(({ login, nom, role }) => ({
  login,
  nom,
  role,
}));

/** Enregistrements de `_admin/users.json` de la démonstration (rôle sur tous les projets). */
export function utilisateursDemo(): Utilisateur[] {
  return COMPTES.map((c) => ({
    login: c.login,
    personneId: null,
    nom: c.nom,
    ...(c.login === LOGIN_ADMIN_DEMO
      ? {
          profilsProjet: {
            'DEMO-2026': { personneId: 'p_camroy01', email: 'c.roy@exemple.test' },
          },
        }
      : {}),
    actif: true,
    hash: c.hash,
    sel: c.sel,
    iterations: 600_000,
    doitChangerMotDePasse: false,
    roles: { '*': c.role },
    derniereConnexion: null,
  }));
}
