/** Écritures de la collection `validationsQualite` : ajout seulement (l'historique ne se modifie pas). */
import { creerActionsCollection } from '@core/store';
import type { EnregistrementQualite } from '../domain/validation';

export const actionsValidations = creerActionsCollection('validationsQualite', (id) => `Validation qualité ${id}`);

const PREFIXES: Record<EnregistrementQualite['type'], string> = { validation: 'VQ', echantillon: 'ECH', 'audit-externe': 'AUD' };

/** Identifiant suivant d'un type (« VQ-001 »), calculé sur la liste relue au moment de l'écriture. */
export function prochainId(records: readonly EnregistrementQualite[], type: EnregistrementQualite['type']): string {
  const prefixe = PREFIXES[type];
  const max = records.reduce((m, r) => {
    const x = new RegExp(`^${prefixe}-(\\d+)$`).exec(r.id);
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return `${prefixe}-${String(max + 1).padStart(3, '0')}`;
}

type SansId<T> = T extends EnregistrementQualite ? Omit<T, 'id'> : never;

/** Ajoute un enregistrement (réponse, échantillon ou audit externe). */
export function ajouter(enregistrement: SansId<EnregistrementQualite>): Promise<EnregistrementQualite> {
  return actionsValidations.creer(
    (records) => ({ ...enregistrement, id: prochainId(records, enregistrement.type) }) as EnregistrementQualite,
    // L'historique ne s'annule pas : une réponse se corrige par une nouvelle réponse.
    { libelle: (id) => `Validation qualité ${id}`, annulable: false },
  );
}

/** Empreinte du contenu d'un enregistrement, sans son identifiant (repérer un doublon venu d'un autre fichier). */
export function empreinte(e: EnregistrementQualite): string {
  const champs = Object.entries(e as unknown as Record<string, unknown>).filter(([k]) => k !== 'id');
  return JSON.stringify(champs.sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Enregistrements d'un fichier importé à ajouter : ceux dont le contenu est déjà présent sont ignorés, les autres reçoivent
 * un identifiant neuf (les numéros d'un autre fichier peuvent déjà être pris). L'ordre du fichier est conservé.
 */
export function aImporter(records: readonly EnregistrementQualite[], entrants: readonly EnregistrementQualite[]): EnregistrementQualite[] {
  const vus = new Set(records.map(empreinte));
  const liste = [...records];
  const nouveaux: EnregistrementQualite[] = [];
  for (const e of entrants) {
    const cle = empreinte(e);
    if (vus.has(cle)) continue;
    vus.add(cle);
    const n = { ...e, id: prochainId(liste, e.type) } as EnregistrementQualite;
    liste.push(n);
    nouveaux.push(n);
  }
  return nouveaux;
}

/** Importe un fichier exporté : ajoute ce qui manque, avec des identifiants neufs ; renvoie le nombre d'ajouts. */
export async function importer(entrants: readonly EnregistrementQualite[]): Promise<number> {
  const ecrits = await actionsValidations.ecrireEnsemble((records) => aImporter(records, entrants).map((creer) => ({ creer })), {
    libelle: 'Import des validations qualité',
    annulable: false,
  });
  return ecrits.length;
}
