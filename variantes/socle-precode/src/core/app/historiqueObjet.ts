/**
 * Historique d'un objet (fiche) : lignes du journal du dépôt pour une collection et un identifiant, mises en forme
 * pour le composant `Historique` de `@core/ui`. Relu quand `version` change (l'objet lui-même, après une écriture).
 */
import { useEffect, useMemo, useState } from 'react';
import type { LigneJournal, NomCollection } from '@core/domain/types';
import { depotActif, recordsDe, useApp } from '@core/store';
import type { EvenementHistorique } from '@core/ui';

const ACTIONS: Record<LigneJournal['action'], string> = {
  create: 'Création',
  update: 'Modification',
  delete: 'Suppression',
  restore: 'Restauration',
  import: 'Import',
  unlock: 'Déverrouillage',
};

/** Texte d'une ligne : « Modification : Étape, Probabilité » (libellés des champs fournis par le module). */
export function texteLigneJournal(ligne: LigneJournal, libellesChamps: Readonly<Record<string, string>> = {}): string {
  const base = ACTIONS[ligne.action] ?? ligne.action;
  if (ligne.action !== 'update' || ligne.apres === null || typeof ligne.apres !== 'object' || Array.isArray(ligne.apres)) return base;
  const champs = Object.keys(ligne.apres).map((c) => libellesChamps[c] ?? c);
  return champs.length > 0 ? `${base} : ${champs.join(', ')}` : base;
}

export interface EtatHistorique {
  evenements: EvenementHistorique[];
  chargement: boolean;
  erreur: string | null;
}

/** Événements d'un objet, du plus récent au plus ancien (auteur : nom du compte s'il est connu). */
export function useHistoriqueObjet(
  collection: NomCollection,
  id: string | null,
  version: unknown,
  libellesChamps: Readonly<Record<string, string>> = {},
): EtatHistorique {
  const comptes = useApp((etat) => recordsDe(etat, 'users'));
  // Résultat de la dernière lecture, rattaché à sa demande : tant qu'il ne correspond pas à la demande courante, on charge.
  const [lu, setLu] = useState<{ demande: { id: string | null }; lignes: LigneJournal[]; erreur: string | null } | null>(null);
  const demande = useMemo(() => ({ collection, id, version }), [collection, id, version]);

  useEffect(() => {
    if (demande.id === null) return;
    let actif = true;
    const id = demande.id;
    Promise.resolve()
      .then(() => depotActif().journal(demande.collection).lire({ collection: demande.collection, id }))
      .then(
        (lecture) => {
          if (actif) setLu({ demande, lignes: lecture.lignes, erreur: null });
        },
        () => {
          if (actif) setLu({ demande, lignes: [], erreur: 'Le journal n’a pas pu être lu.' });
        },
      );
    return () => {
      actif = false;
    };
  }, [demande]);

  const etat = lu?.demande === demande ? lu : null;
  // Pendant une relecture du même objet, l'historique précédent reste affiché (pas de clignotement).
  const lignes = etat?.lignes ?? (lu?.demande.id === id ? lu.lignes : []);
  const noms = new Map(comptes.map((c) => [c.login, c.nom]));
  const evenements = lignes.map((l) => ({
    date: l.ts,
    auteur: noms.get(l.user) ?? l.user,
    action: texteLigneJournal(l, libellesChamps),
    ...(l.motif ? { details: l.motif } : {}),
  }));
  return { evenements, chargement: etat === null && id !== null, erreur: etat?.erreur ?? null };
}
