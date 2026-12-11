/**
 * Sections pliables du menu latéral : sections pliées mémorisées par compte sur le poste (`localStorage`),
 * toutes dépliées par défaut. Le compte n'est pas écrit en clair : la clé porte une empreinte courte de son identifiant.
 */

const PREFIXE_CLE = 'socle.menu-plie.';

/** Empreinte FNV-1a 32 bits en hexadécimal (clé de stockage, pas une protection : rien de secret n'est mémorisé). */
function empreinte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Clé de stockage des sections pliées d'un compte (`socle.menu-plie.<empreinte>`), « anonyme » hors session. */
export function cleMenuPlie(compte: string | null | undefined): string {
  return `${PREFIXE_CLE}${compte ? empreinte(compte) : 'anonyme'}`;
}

function stockage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Sections pliées mémorisées (vide si rien n'est mémorisé, si la valeur est illisible ou si le stockage est indisponible). */
export function lireSectionsPliees(cle: string): ReadonlySet<string> {
  try {
    const brut = stockage()?.getItem(cle);
    if (!brut) return new Set();
    const valeur: unknown = JSON.parse(brut);
    return Array.isArray(valeur) ? new Set(valeur.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

/** Mémorise les sections pliées ; aucune section pliée : la clé est retirée (retour au défaut). */
export function memoriserSectionsPliees(cle: string, pliees: ReadonlySet<string>): void {
  try {
    const s = stockage();
    if (!s) return;
    if (pliees.size === 0) s.removeItem(cle);
    else s.setItem(cle, JSON.stringify([...pliees].sort()));
  } catch {
    /* stockage indisponible : le pliage vaut pour la session seulement */
  }
}

/** Plie la section si elle est dépliée, la déplie sinon. */
export function basculerSection(pliees: ReadonlySet<string>, titre: string): ReadonlySet<string> {
  const suivant = new Set(pliees);
  if (suivant.has(titre)) suivant.delete(titre);
  else suivant.add(titre);
  return suivant;
}

/** La section de l'écran courant est toujours dépliée à l'arrivée : la retire des sections pliées (même ensemble si rien ne change). */
export function deplierSectionActive(pliees: ReadonlySet<string>, sectionActive: string | null): ReadonlySet<string> {
  if (!sectionActive || !pliees.has(sectionActive)) return pliees;
  const suivant = new Set(pliees);
  suivant.delete(sectionActive);
  return suivant;
}
