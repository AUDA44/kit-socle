/** Actions de la collection partagée des vues enregistrées. */
import { creerActionsCollection } from '@core/store';

export const actionsVues = creerActionsCollection('vues', (id) => `Vue enregistrée « ${id} »`);
