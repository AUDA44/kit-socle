/** Collection racine `parametres` (`_admin/parametres.json`) : réglages de toute l'application, dont l'apparence (S12). */
import { z } from 'zod';
import { definirCollection } from '@core/domain/collections';
import { conforme, texte } from '@core/domain/schemas';
import { parametresApparenceSchema } from '@core/themes';
import type { DocumentApparence } from '../domain/apparence';

declare module '@core/domain/types' {
  interface RecordsParCollection {
    parametres: DocumentApparence;
  }
}

/**
 * Un document par réglage (clé `id`). Le fichier est sous `_admin/` : lisible par tout compte connecté, modifiable
 * seulement par un administrateur (règle du serveur en V2, sécurité de la base en V3, droit `admin.apparence` à l'écran).
 */
export const documentParametresSchema = conforme<DocumentApparence>()(
  parametresApparenceSchema.extend({ id: texte, modifiePar: z.string().optional(), modifieLe: z.string().optional() }).passthrough(),
);

export const COLLECTION_PARAMETRES = definirCollection({
  nom: 'parametres',
  fichier: '_admin/parametres.json',
  niveau: 'racine',
  cle: 'id',
  ordre: 2,
  schema: documentParametresSchema,
});
