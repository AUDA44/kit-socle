import { createElement } from 'react';
import { ROLES_ADMINISTRATION, ROLES_GESTION_DONNEES } from '@core/auth/domain/comptes';
import type { ModuleDefinition } from '@core/registry';
import { estOngletAdmin, ONGLETS_ADMIN } from './domain/onglets';
import { AdminPage } from './ui/Page';

export const MODULE_ADMIN: ModuleDefinition = {
  id: 'admin',
  nom: 'Administration',
  routes: [
    {
      nom: 'admin',
      chemin: '/admin/:onglet?',
      parametres: { onglet: { valeurs: ONGLETS_ADMIN, defaut: 'utilisateurs' } },
      droit: 'admin.utilisateurs',
      ecran: ({ route }) => createElement(AdminPage, { onglet: estOngletAdmin(route.onglet) ? route.onglet : 'utilisateurs' }),
    },
  ],
  menu: [
    {
      id: 'admin',
      section: 'Données',
      libelle: 'Administration',
      chemin: '/admin/utilisateurs',
      icone: 'admin',
      ordre: 20,
      actifSur: ['admin'],
    },
  ],
  droits: [
    {
      id: 'listes.consulter',
      libelle: 'Consulter les listes et le parcours des statuts',
      roles: ROLES_ADMINISTRATION,
    },
    { id: 'listes.modifier', libelle: 'Modifier les listes du projet', roles: ROLES_GESTION_DONNEES },
    { id: 'admin.utilisateurs', libelle: 'Gérer les utilisateurs', roles: ['admin'] },
    { id: 'admin.projets', libelle: 'Gérer les projets', roles: ['admin'] },
    { id: 'admin.editeur-json', libelle: 'Éditeur JSON', roles: ['admin'] },
  ],
  collections: [],
};
