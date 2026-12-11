/** Alertes à traiter : tri par gravité, puis date (récentes d'abord), puis titre ; comptage par catégorie. */
export type GraviteAlerte = 'critique' | 'attention' | 'info';

export interface AlerteListe<C extends string = string> {
  id: string;
  gravite: GraviteAlerte;
  categorie: C;
  titre: string;
  detail?: string;
  /** Date ISO (AAAA-MM-JJ ou date et heure). */
  date?: string;
  /** Lien `#/…` ; sinon l'action `onOuvrir` de la liste. */
  lien?: string;
}

const RANG: Readonly<Record<GraviteAlerte, number>> = { critique: 0, attention: 1, info: 2 };
export const LIBELLES_GRAVITE: Readonly<Record<GraviteAlerte, string>> = {
  critique: 'Critique',
  attention: 'Attention',
  info: 'Information',
};

export function trierAlertes<C extends string>(alertes: readonly AlerteListe<C>[]): AlerteListe<C>[] {
  return [...alertes].sort(
    (a, b) => RANG[a.gravite] - RANG[b.gravite] || (b.date ?? '').localeCompare(a.date ?? '') || a.titre.localeCompare(b.titre, 'fr'),
  );
}

export function compterParCategorie<C extends string>(
  alertes: readonly AlerteListe<C>[],
  categories: readonly C[],
): Record<C | 'tous', number> {
  const compte = { tous: alertes.length } as Record<C | 'tous', number>;
  for (const c of categories) compte[c] = 0;
  for (const a of alertes) compte[a.categorie] = (compte[a.categorie] ?? 0) + 1;
  return compte;
}
