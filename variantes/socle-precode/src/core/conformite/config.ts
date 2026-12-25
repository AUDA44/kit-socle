/**
 * Conformité (D6) : données personnelles traitées, durées de conservation et contacts, décidés au cadrage
 * dans `src/conformite.json`. Ce fichier alimente la mention d'information de l'écran de connexion,
 * l'onglet « Données personnelles » de l'administration et les documents de `docs/conformite/`
 * (`npm run conformite`). « à confirmer » = valeur par défaut du cadrage express, à remplacer avant la finition.
 */
import { z } from 'zod';
import brut from '@/conformite.json';

export const A_CONFIRMER = 'à confirmer';

export const configConformiteSchema = z.object({
  version: z.literal(1),
  donneesPersonnelles: z.object({
    /** Personnes concernées : `aucune` si l'application ne traite aucune donnée personnelle. */
    personnes: z.enum(['aucune', 'collaborateurs', 'externes', 'collaborateurs et externes']),
    categories: z.array(z.string().trim().min(1)),
    finalite: z.string().trim().min(1),
    baseLegale: z.string().trim().min(1),
    /** Données de santé, opinions, etc. (article 9 du RGPD) : à éviter ; `true` impose une analyse d'impact. */
    donneesSensibles: z.boolean(),
  }),
  conservation: z.object({
    /** Durée de conservation du journal des actions, en mois (1 à 120). */
    journalMois: z.number().int().min(1).max(120),
    /** Délai après lequel un compte désactivé est signalé à l'administrateur pour suppression, en mois. */
    comptesInactifsMois: z.number().int().min(1).max(120),
  }),
  contacts: z.object({
    responsableTraitement: z.string().trim().min(1),
    dpo: z.string().trim().min(1),
    referentAccessibilite: z.string().trim().min(1),
  }),
  /**
   * Facultatif : destinataires et sous-traitants hors de l'entreprise (ex. fournisseur d'IA appelé depuis le navigateur),
   * repris dans le registre, la fiche RSE et le RGESN (`tools/conformite.mjs`). Absent : aucun service externe.
   */
  servicesExternes: z
    .array(
      z.object({
        nom: z.string().trim().min(1),
        role: z.string().trim().min(1),
        donnees: z.string().trim().min(1),
        condition: z.string().trim().min(1),
        transfert: z.string().trim().min(1),
        garanties: z.string().trim().min(1),
      }),
    )
    .optional(),
});

export type ConfigConformite = z.infer<typeof configConformiteSchema>;

/** Configuration validée ; une erreur de `src/conformite.json` empêche le démarrage (et échoue aux tests). */
export function lireConfigConformite(valeur: unknown): ConfigConformite {
  const r = configConformiteSchema.safeParse(valeur);
  if (!r.success) {
    const detail = r.error.issues.map((i) => `${i.path.join('.') || 'racine'} : ${i.message}`).join(' ; ');
    throw new Error(`src/conformite.json invalide : ${detail}`);
  }
  return r.data;
}

export const CONFORMITE: ConfigConformite = lireConfigConformite(brut);

/** Vrai si la valeur n'est pas encore décidée (cadrage express). */
export const aConfirmer = (valeur: string): boolean => valeur.toLowerCase().includes(A_CONFIRMER);

/** Champs encore « à confirmer » (chemins lisibles), vide quand le cadrage est complet. */
export function champsAConfirmer(config: ConfigConformite): string[] {
  const champs: [string, string][] = [
    ['donneesPersonnelles.finalite', config.donneesPersonnelles.finalite],
    ['donneesPersonnelles.baseLegale', config.donneesPersonnelles.baseLegale],
    ['contacts.responsableTraitement', config.contacts.responsableTraitement],
    ['contacts.dpo', config.contacts.dpo],
    ['contacts.referentAccessibilite', config.contacts.referentAccessibilite],
    ...config.donneesPersonnelles.categories.map((c, i): [string, string] => [`donneesPersonnelles.categories[${i}]`, c]),
    ...(config.servicesExternes ?? []).flatMap((s, i) =>
      (['nom', 'role', 'donnees', 'condition', 'transfert', 'garanties'] as const).map((k): [string, string] => [
        `servicesExternes[${i}].${k}`,
        s[k],
      ]),
    ),
  ];
  return champs.filter(([, v]) => aConfirmer(v)).map(([chemin]) => chemin);
}
