/**
 * Assemblage des modules : seul fichier qui connaît la liste des modules actifs.
 * Retirer un module de `MODULES` le retire du menu, des routes, des droits et des collections.
 */
import { SOCLE } from '@core/app/socle';
import { construireRegistre, type ModuleDefinition, type Registre } from '@core/registry';
import { MODULE_ADMIN } from './admin';

// Un module par ligne : chaque nouveau module ajoute une ligne (fusion sans conflit en construction parallèle).
// prettier-ignore
export const MODULES: readonly ModuleDefinition[] = [
  MODULE_ADMIN,
];

/** Registre du socle et des modules donnés (tous par défaut). */
export function creerRegistre(modules: readonly ModuleDefinition[] = MODULES): Registre {
  return construireRegistre([SOCLE, ...modules]);
}
