/**
 * Registre complet (socle + tous les modules, avec leurs écrans) pour les tests qui en ont besoin : routes, menu,
 * droits, catalogue des collections. À importer en tête du fichier de test : `import '@/testRegistre';`.
 * Il n'est plus chargé avant chaque fichier (testSetup) : charger tous les écrans coûtait ≈ 0,8 s par fichier, soit
 * plus de la moitié de la durée des tests unitaires, pour des tests de règles métier qui n'en ont pas besoin.
 */
import { installerRegistre } from '@core/registry';
import { creerRegistre } from '@modules/index';

installerRegistre(creerRegistre());
