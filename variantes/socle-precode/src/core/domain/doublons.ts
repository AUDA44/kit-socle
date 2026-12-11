export function identifiantsDupliques<T>(objets: readonly T[], identifiant: (objet: T) => string): string[] {
  const vus = new Set<string>();
  const doublons = new Set<string>();
  for (const objet of objets) {
    const id = identifiant(objet);
    if (vus.has(id)) doublons.add(id);
    vus.add(id);
  }
  return [...doublons];
}
