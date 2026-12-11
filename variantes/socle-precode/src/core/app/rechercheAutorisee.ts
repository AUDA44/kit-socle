/**
 * Recherche Ctrl+K selon les droits du rôle : une page, une personne de l'annuaire ou un objet n'est proposé que si le rôle du
 * compte peut afficher l'écran de son chemin (même règle que le menu : droit de la route). Exemple : un rôle sans accès à
 * l'administration ne reçoit pas les personnes de l'annuaire.
 */
import { roleAutorise, droitDeRoute } from '@core/auth/permissions';
import type { Role } from '@core/domain/types';
import { registreActif, type DocumentRecherche, type EtatLecture, type Registre } from '@core/registry';
import { parseHash, resoudreRoute } from './router';

/**
 * Vrai si le rôle peut ouvrir l'écran du chemin. Rôle inconnu (`null` ou absent : hors session, la palette n'est pas
 * affichée) : aucun filtre, comportement d'origine. Chemin sans droit (accueil, route libre) : toujours proposé.
 */
export function cheminAutorisePourRole(role: Role | null | undefined, chemin: string, registre: Registre = registreActif()): boolean {
  if (role === null || role === undefined) return true;
  const droit = droitDeRoute(resoudreRoute(parseHash(chemin), registre).nom, registre);
  return droit === undefined || roleAutorise(role, droit, registre);
}

/** Écran de l'annuaire (Administration), ouvert par un résultat « Personne ». */
const CHEMIN_ANNUAIRE = '/admin/annuaire';

/**
 * Documents indexés par la palette Ctrl+K pour le compte de la lecture : pages du menu (visibles et autorisées), personnes de
 * l'annuaire, puis objets déclarés par les modules (autorisés). Une personne de l'annuaire n'est proposée que si le rôle peut
 * ouvrir l'annuaire, et seulement si aucun objet de module n'ouvre déjà la même personne (`query.personne`, par exemple la fiche
 * d'un module « Équipe ») : pas de doublon, et le résultat proposé est celui que le compte peut ouvrir.
 */
export function documentsRecherche(lecture: EtatLecture, registre: Registre = registreActif()): DocumentRecherche[] {
  const role = lecture.roleCourant;
  const pages = registre.menu
    .filter((entree) => (entree.visible?.(lecture) ?? true) && cheminAutorisePourRole(role, entree.chemin, registre))
    .map((entree) => ({
      id: `page:${entree.id}`,
      titre: entree.libelle,
      texte: `${entree.libelle} ${entree.section}`,
      categorie: 'Page',
      chemin: entree.chemin,
    }));
  const objets = registre.modules
    .flatMap((module) => module.recherche?.(lecture) ?? [])
    .filter((document) => cheminAutorisePourRole(role, document.chemin, registre));
  const dejaOuvertes = new Set(objets.flatMap((document) => (document.query?.personne ? [document.query.personne] : [])));
  const personnes = cheminAutorisePourRole(role, CHEMIN_ANNUAIRE, registre)
    ? lecture
        .records('personnes')
        .filter((personne) => !dejaOuvertes.has(personne.id))
        .map((personne) => ({
          id: `personne:${personne.id}`,
          titre: `${personne.prenom} ${personne.nom}`,
          texte: [personne.prenom, personne.nom, personne.initiales, personne.email, personne.fonction].filter(Boolean).join(' '),
          categorie: 'Personne',
          chemin: CHEMIN_ANNUAIRE,
          query: { personne: personne.id },
        }))
    : [];
  return [...pages, ...personnes, ...objets];
}
