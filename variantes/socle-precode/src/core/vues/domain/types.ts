/** Vues enregistrées (`vues.json`) : filtres nommés d'un écran, partagés ou personnels. */
export interface VueEnregistree {
  id: string;
  nom: string;
  ecran: string;
  filtres: Record<string, unknown>;
  partagee: boolean;
  auteur: string;
}
