/** Annuaire du projet (`personnes.json`) : noyau partagé par tous les modules. */

export interface Personne {
  /** 'p_' + 8 caractères. */
  id: string;
  nom: string;
  prenom: string;
  initiales: string;
  /** Couleur d'avatar. */
  couleur: string;
  societe: string | null;
  fonction: string | null;
  entite: string | null;
  email: string | null;
  /** Variantes de nom rencontrées à l'import. */
  alias: string[];
}
