export type ModeFusion = 'fusionner' | 'ajouter' | 'remplacer';

export interface ConflitFusion<T> {
  cle: string;
  champ: string;
  valeurExcel: unknown;
  valeurApplication: unknown;
  valeurImportPrecedent: unknown;
  actuel: T;
}

export interface ResultatFusion<T> {
  records: T[];
  crees: number;
  misAJour: number;
  inchanges: number;
  conflits: ConflitFusion<T>[];
  empreintes: Record<string, unknown>;
}

const identique = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Fusionne les seuls champs modifiés depuis le dernier import, en révélant les modifications concurrentes. */
export function fusionnerParCle<T extends Record<string, unknown>>(
  importes: readonly T[],
  actuels: readonly T[],
  precedents: Readonly<Record<string, unknown>>,
  cle: keyof T,
  mode: ModeFusion = 'fusionner',
  arbitrages: Readonly<Record<string, 'application' | 'excel'>> = {},
): ResultatFusion<T> {
  if (mode === 'remplacer') {
    return {
      records: importes.map((record) => structuredClone(record)),
      crees: importes.length,
      misAJour: 0,
      inchanges: 0,
      conflits: [],
      empreintes: Object.fromEntries(importes.map((record) => [String(record[cle]), structuredClone(record)])),
    };
  }
  const index = new Map(actuels.map((record) => [String(record[cle]), record]));
  const empreintes: Record<string, unknown> = {};
  const conflits: ConflitFusion<T>[] = [];
  let crees = 0;
  let misAJour = 0;
  let inchanges = 0;
  const records: T[] = [...actuels];
  for (const incoming of importes) {
    const id = String(incoming[cle]);
    empreintes[id] = structuredClone(incoming);
    const actuel = index.get(id);
    if (!actuel) {
      records.push(structuredClone(incoming));
      crees += 1;
      continue;
    }
    if (mode === 'ajouter') {
      inchanges += 1;
      continue;
    }
    const precedent = precedents[id] as Record<string, unknown> | undefined;
    if (!precedent) {
      inchanges += 1;
      continue;
    }
    const prochain: Record<string, unknown> = { ...actuel };
    let modifie = false;
    for (const champ of Object.keys(incoming)) {
      if (champ === cle || identique(incoming[champ], precedent[champ])) continue;
      const conflit = !identique(actuel[champ], precedent[champ]);
      const choix = arbitrages[`${id}.${champ}`];
      if (conflit && !choix) {
        conflits.push({
          cle: id,
          champ,
          valeurExcel: incoming[champ],
          valeurApplication: actuel[champ],
          valeurImportPrecedent: precedent[champ],
          actuel,
        });
        continue;
      }
      if (!conflit || choix === 'excel') {
        prochain[champ] = structuredClone(incoming[champ]);
        modifie = true;
      }
    }
    if (modifie) {
      const position = records.findIndex((record) => String(record[cle]) === id);
      if (position >= 0) records[position] = prochain as T;
      misAJour += 1;
    } else inchanges += 1;
  }
  return { records, crees, misAJour, inchanges, conflits, empreintes };
}
