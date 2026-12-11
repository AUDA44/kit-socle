/**
 * Collection racine `validationsQualite` (`_qualite/validations.json`) : réponses aux critères manuels, échantillon d'écrans
 * RGAA et audits externes (v21). Les enregistrements s'ajoutent sans jamais se remplacer : la réponse la plus récente compte
 * et l'historique reste lisible.
 *
 * Droits : lecture par tout compte connecté ; écriture par un administrateur ou le rôle global `qualite` (droit
 * `qualite.valider` à l'écran, règle du serveur en V2, sécurité de la base en V3).
 */
import { z } from 'zod';
import { definirCollection } from '@core/domain/collections';
import { conforme, dateIsoSchema, texte } from '@core/domain/schemas';
import type { EnregistrementQualite } from '../domain/validation';

declare module '@core/domain/types' {
  interface RecordsParCollection {
    validationsQualite: EnregistrementQualite;
  }
}

const commun = { id: texte, par: texte, le: dateIsoSchema };

const validationSchema = z
  .object({
    ...commun,
    type: z.literal('validation'),
    critere: texte,
    ecran: z.string().min(1).nullable(),
    reponse: z.enum(['oui', 'non', 'na']),
    justification: z.string(),
    preuve: z.string(),
  })
  .passthrough();

const echantillonSchema = z
  .object({
    ...commun,
    type: z.literal('echantillon'),
    ecrans: z.array(z.object({ id: texte, nom: texte })),
  })
  .passthrough();

const auditSchema = z
  .object({
    ...commun,
    type: z.literal('audit-externe'),
    referentiel: texte,
    organisme: texte,
    date: dateIsoSchema,
    taux: z.number().min(0).max(100),
    lien: texte,
  })
  .passthrough();

export const enregistrementQualiteSchema = conforme<EnregistrementQualite>()(
  z.discriminatedUnion('type', [validationSchema, echantillonSchema, auditSchema]),
);

export const COLLECTION_VALIDATIONS = definirCollection({
  nom: 'validationsQualite',
  fichier: '_qualite/validations.json',
  niveau: 'racine',
  cle: 'id',
  ordre: 95,
  schema: enregistrementQualiteSchema,
});
