import { createElement } from 'react';
import { ROLES } from '@core/auth/domain/comptes';
import type { Role } from '@core/domain/types';
import type { ModuleDefinition } from '@core/registry';
import { COLLECTION_VALIDATIONS } from './data/schema';
import { PageQualite } from './ui/PageQualite';

/** Rôles de la qualité : l'administrateur, et le rôle `qualite` s'il existe dans `src/parametres.ts` (retirable). */
export const ROLES_QUALITE: readonly Role[] = ROLES.filter((r) => r === 'admin' || (r as string) === 'qualite');

export const MODULE_QUALITE: ModuleDefinition = {
  id: 'qualite',
  nom: 'Qualité',
  routes: [
    {
      nom: 'qualite',
      chemin: '/qualite',
      droit: 'qualite.consulter',
      ecran: () => createElement(PageQualite),
    },
  ],
  menu: [
    {
      id: 'qualite',
      section: 'Données',
      libelle: 'Qualité',
      chemin: '/qualite',
      icone: 'cible',
      ordre: 25,
    },
  ],
  droits: [
    { id: 'qualite.consulter', libelle: 'Consulter le rapport qualité', roles: ROLES_QUALITE },
    { id: 'qualite.valider', libelle: 'Valider les critères qualité', roles: ROLES_QUALITE },
  ],
  collections: [COLLECTION_VALIDATIONS],
};
