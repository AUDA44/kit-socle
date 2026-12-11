import type { Personne } from '@core/annuaire/domain/types';
import { cleNom, normaliser, rapprocherPersonneParIdentite } from '@core/domain/normaliser';
import type { Utilisateur } from '@core/domain/types';
import { emailDejaUtilise, profilPourProjet } from './profils';

export interface PropositionRattachement {
  personne: Personne | null;
  message: string;
}

export function proposerRattachement(utilisateur: Utilisateur, codeProjet: string, annuaire: readonly Personne[]): PropositionRattachement {
  const profil = profilPourProjet(utilisateur, codeProjet, annuaire);
  const liee = annuaire.find((personne) => personne.id === profil.personneId);
  if (liee) return { personne: null, message: 'Déjà rattaché : lien conservé.' };
  // Les formes abrégées acceptées à l'import ne suffisent pas pour suggérer une identité de compte.
  const nom = cleNom(utilisateur.nom);
  const candidats = annuaire.filter(
    (personne) =>
      [`${personne.prenom} ${personne.nom}`, `${personne.nom} ${personne.prenom}`, ...personne.alias].some(
        (variante) => cleNom(variante) === nom && nom !== '',
      ) ||
      (normaliser(profil.email) !== '' && normaliser(personne.email) === normaliser(profil.email)),
  );
  const resultat = rapprocherPersonneParIdentite(utilisateur.nom, profil.email, candidats);
  if (resultat.statut === 'correspondance' && !resultat.emailAmbigu) {
    return {
      personne: resultat.personne,
      message: resultat.par === 'email' ? 'E-mail unique · à confirmer' : 'Nom ou alias unique · à confirmer',
    };
  }
  return {
    personne: null,
    message:
      resultat.statut === 'introuvable'
        ? 'Aucune correspondance : choisissez une personne.'
        : 'Identité ambiguë ou divergente : choix manuel requis.',
  };
}

export interface RattachementConfirme {
  compte: Utilisateur;
  personneId: string;
}

export function proposerComptesPersonne(
  personne: Personne,
  codeProjet: string,
  utilisateurs: readonly Utilisateur[],
  annuaire: readonly Personne[] = [personne],
) {
  const nom = [cleNom(`${personne.prenom} ${personne.nom}`), cleNom(`${personne.nom} ${personne.prenom}`), ...personne.alias.map(cleNom)];
  const candidats = utilisateurs.filter((compte) => {
    const profil = profilPourProjet(compte, codeProjet, annuaire);
    if (profil.personneId && profil.personneId !== personne.id) return false;
    return (
      nom.includes(cleNom(compte.nom)) ||
      (!!personne.email &&
        [profil.email, ...Object.values(compte.profilsProjet ?? {}).map((p) => p.email)].some(
          (email) => normaliser(email) === normaliser(personne.email),
        ))
    );
  });
  const unique = candidats.length === 1 ? candidats[0] : null;
  const profil = unique ? profilPourProjet(unique, codeProjet, annuaire) : null;
  const coherent =
    unique &&
    nom.includes(cleNom(unique.nom)) &&
    (!profil?.email || !personne.email || normaliser(profil.email) === normaliser(personne.email));
  return { candidats, compte: coherent ? unique : null };
}

export function appliquerRattachements(
  utilisateurs: readonly Utilisateur[],
  codeProjet: string,
  annuaire: readonly Personne[],
  demandes: readonly RattachementConfirme[],
): Utilisateur[] {
  if (demandes.length === 0) throw new Error('Choisissez au moins un rattachement à confirmer.');
  const logins = new Set<string>();
  const personnes = new Set<string>();
  for (const demande of demandes) {
    const actuel = utilisateurs.find((compte) => compte.login === demande.compte.login);
    if (!actuel || JSON.stringify(actuel) !== JSON.stringify(demande.compte)) {
      throw new Error(`Le compte ${demande.compte.login} a changé. Rechargez les propositions avant de confirmer.`);
    }
    if (logins.has(actuel.login)) throw new Error(`Le compte ${actuel.login} figure plusieurs fois dans la sélection.`);
    logins.add(actuel.login);
    if (!actuel.roles[codeProjet] && !actuel.roles['*']) {
      throw new Error(`Le compte ${actuel.login} n’a pas accès à ce projet.`);
    }
    const profil = profilPourProjet(actuel, codeProjet, annuaire);
    if (annuaire.some((personne) => personne.id === profil.personneId)) {
      throw new Error(`Le compte ${actuel.login} est déjà rattaché. Modifiez son lien depuis Utilisateurs.`);
    }
    const personne = annuaire.find((item) => item.id === demande.personneId);
    if (!personne) throw new Error('La personne choisie n’existe plus dans l’annuaire. Rechargez les propositions.');
    if (
      personnes.has(personne.id) ||
      utilisateurs.some((autre) => autre.login !== actuel.login && profilPourProjet(autre, codeProjet, annuaire).personneId === personne.id)
    ) {
      throw new Error(`${personne.prenom} ${personne.nom} est déjà associé à un autre compte sur ce projet.`);
    }
    personnes.add(personne.id);
  }
  const resultat = utilisateurs.map((compte) => {
    const demande = demandes.find((item) => item.compte.login === compte.login);
    if (!demande) return compte;
    const personne = annuaire.find((item) => item.id === demande.personneId);
    const profil = profilPourProjet(compte, codeProjet, annuaire);
    return {
      ...compte,
      personneId: demande.personneId,
      profilsProjet: {
        ...compte.profilsProjet,
        [codeProjet]: { ...profil, personneId: demande.personneId, email: profil.email ?? personne?.email ?? null },
      },
    };
  });
  for (const demande of demandes) {
    const profil = resultat.find((compte) => compte.login === demande.compte.login)?.profilsProjet?.[codeProjet];
    if (emailDejaUtilise(profil?.email ?? null, demande.compte.login, codeProjet, resultat, annuaire)) {
      throw new Error(`L’e-mail du compte ${demande.compte.login} est déjà utilisé par un autre compte sur ce projet.`);
    }
  }
  return resultat;
}
