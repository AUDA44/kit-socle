/**
 * Schéma Zod de `projet.json`. Les champs inconnus sont conservés (`passthrough`) : un fichier écrit par une version
 * antérieure du socle (référentiels de recette, par exemple) se lit toujours, sans perte.
 */
import { z } from 'zod';
import { conforme, enteteSchema, texte } from '@core/domain/schemas';
import type { FichierProjet } from '../domain/types';

export const listesProjetSchema = z.record(z.string().min(1), z.array(z.string())).prefault({});

export const fichierProjetSchema = conforme<FichierProjet>()(
  enteteSchema
    .extend({
      collection: texte.refine((v) => v === 'projet', { message: '« projet » attendu' }),
      listes: listesProjetSchema,
      parametres: z
        .object({
          modelesImport: z.record(z.string(), z.unknown()).prefault({}),
          listesModifiees: z.boolean().optional(),
        })
        .passthrough()
        .prefault({}),
    })
    .passthrough(),
);
