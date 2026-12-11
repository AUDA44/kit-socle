/** Actions du noyau annuaire : les personnes sont partagées entre les modules. */
import { creerActionsCollection } from '@core/store';
import { normaliser, rapprocherPersonneParIdentite, initiales } from '@core/domain/normaliser';
import type { Depot } from '@core/storage/repository';
import type { Personne } from '../domain/types';

export const actionsPersonnes = creerActionsCollection('personnes', (id) => `Personne ${id}`);

const PALETTE_PERSONNES = ['#4F46E5', '#0891B2', '#059669', '#D97706', '#7C3AED', '#DB2777', '#2563EB'];

export interface IntentionCreationPersonne {
  cle: string;
  id: string;
  prenom: string;
  nom: string;
  email: string | null;
  distincte: boolean;
}

/**
 * Ajoute les personnes manquantes sous le dépôt annuaire. La relecture sous verrou rend une reprise
 * idempotente après un échec du fichier global des comptes.
 */
export async function creerPersonnesImportees(
  depot: Depot,
  intentions: readonly IntentionCreationPersonne[],
): Promise<{ personnesParCle: Readonly<Record<string, string>>; nombreCree: number }> {
  if (intentions.length === 0) return { personnesParCle: {}, nombreCree: 0 };
  if (new Set(intentions.map((intention) => intention.id)).size !== intentions.length) {
    throw new Error('Le lot contient des identifiants de personne en double.');
  }

  const resultat = await depot.mutate(
    'personnes',
    (fichier) => {
      const records = [...fichier.records];
      const idsExistants = new Set(records.map((personne) => personne.id));
      let changements = false;

      for (const [index, intention] of intentions.entries()) {
        const email = intention.email?.trim() || null;
        const emailCle = normaliser(email);
        const parEmail = emailCle ? records.filter((personne) => normaliser(personne.email) === emailCle) : [];
        if (parEmail.length > 1) {
          throw new Error(`L’adresse « ${email} » correspond à plusieurs personnes de l’annuaire.`);
        }
        const correspondanceEmail = parEmail[0];
        if (correspondanceEmail) {
          if (
            normaliser(`${correspondanceEmail.prenom} ${correspondanceEmail.nom}`) !== normaliser(`${intention.prenom} ${intention.nom}`)
          ) {
            throw new Error(`L’adresse « ${email} » est déjà liée à une autre personne.`);
          }
          continue;
        }

        const correspondanceNom = rapprocherPersonneParIdentite(`${intention.prenom} ${intention.nom}`, email, records);
        if (!intention.distincte && correspondanceNom.statut === 'correspondance') continue;
        if (!intention.distincte && (correspondanceNom.statut === 'ambigu' || correspondanceNom.statut === 'divergence')) {
          throw new Error(`Le rattachement de ${intention.prenom} ${intention.nom} est devenu ambigu ; aucun compte n’a été écrit.`);
        }
        if (intention.distincte && !email) {
          throw new Error('Une personne distincte doit avoir un e-mail unique pour permettre une reprise idempotente.');
        }
        if (idsExistants.has(intention.id)) {
          throw new Error(`L’identifiant technique ${intention.id} existe déjà dans l’annuaire.`);
        }
        const couleur = PALETTE_PERSONNES[(records.length + index) % PALETTE_PERSONNES.length] ?? '#4F46E5';
        const personne: Personne = {
          id: intention.id,
          nom: intention.nom.trim(),
          prenom: intention.prenom.trim(),
          initiales: initiales(intention.prenom, intention.nom),
          couleur,
          societe: null,
          fonction: null,
          entite: null,
          email,
          alias: [],
        };
        records.push(personne);
        idsExistants.add(personne.id);
        changements = true;
      }
      return changements ? { ...fichier, records } : fichier;
    },
    { motif: 'Création de personnes depuis l’import de comptes utilisateurs' },
  );

  const personnesParCle: Record<string, string> = {};
  for (const intention of intentions) {
    const candidats = intention.email
      ? resultat.donnees.records.filter(
          (personne) =>
            normaliser(personne.email) === normaliser(intention.email) &&
            normaliser(`${personne.prenom} ${personne.nom}`) === normaliser(`${intention.prenom} ${intention.nom}`),
        )
      : resultat.donnees.records.filter(
          (personne) => normaliser(`${personne.prenom} ${personne.nom}`) === normaliser(`${intention.prenom} ${intention.nom}`),
        );
    if (candidats.length !== 1 || !candidats[0]) {
      throw new Error(`Impossible de confirmer le rattachement de ${intention.prenom} ${intention.nom} après écriture.`);
    }
    personnesParCle[intention.cle] = candidats[0].id;
  }
  return {
    personnesParCle,
    nombreCree: resultat.changements.filter((changement) => changement.action === 'create').length,
  };
}
