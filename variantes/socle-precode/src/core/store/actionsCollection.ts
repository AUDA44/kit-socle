/**
 * Actions génériques d'une collection (créer, modifier, supprimer un objet) : écriture par `Depot.mutate`
 * (verrou, validation, journal) puis inscription dans la pile d'annulation. Chaque module les expose
 * dans `data/actions.ts` pour ses propres collections.
 *
 * Écriture concurrente (plusieurs postes) : le dépôt rejoue la fonction d'écriture sur le fichier relu quand
 * sa version a changé. Tout ce qui dépend des autres objets de la collection (référence suivante `CLI-013`,
 * unicité d'un nom) se calcule donc **dans** l'écriture, par les formes rejouables :
 * `creer((records) => objet)` et `modifier(id, (objet, records) => suivant)`, où `records` est la liste relue
 * au moment de l'écriture. Ces fonctions sont pures et peuvent lever l'erreur de règle du module pour refuser
 * (aucune écriture). Le pré-contrôle sur l'état affiché reste utile pour les messages par champ.
 *
 * Plusieurs objets liés de la même collection (nouvelle version V(n+1) **et** V(n) « remplacée ») : `ecrireEnsemble(
 * (records) => [{ creer: … }, { modifier: … }])` les écrit en **un seul** `Depot.mutate` (même contrôle de version, même
 * rejeu sur le fichier relu) : tout est écrit ou rien ne l'est, et une seule entrée d'annulation regroupe les opérations.
 */
import { CLES_COLLECTIONS } from '@core/domain/collections';
import type { NomCollection, RecordsParCollection } from '@core/domain/types';
import { ErreurStockage } from '@core/storage/errors';
import { egal } from '@core/storage/journal';
import type { Mutation, MetaMutation } from '@core/storage/repository';
import { enregistrerAnnulation, type ObjetJson, type Operation } from './undo';
import { depotActif } from './useApp';

export interface OptionsAction {
  /**
   * Libellé de l'annulation (toast « Annuler ») ; par défaut « Modification : Ticket ANO-031 ».
   * Forme fonction : reçoit l'identifiant de l'objet écrit (utile quand il est calculé dans l'écriture).
   */
  libelle?: string | ((id: string) => string);
  /** Faux : la modification n'entre pas dans la pile d'annulation. */
  annulable?: boolean;
  /** Motif journalisé. */
  motif?: string;
}

/**
 * Fabrique rejouable d'un nouvel objet : reçoit les enregistrements relus au moment de l'écriture (copie) et
 * renvoie l'objet à ajouter ; lève une erreur pour refuser. Pure : elle peut être appelée plusieurs fois.
 */
export type FabriqueObjet<T> = (records: readonly T[]) => T;

/** Modification rejouable : objet relu et enregistrements relus (copies) → objet suivant ; lève une erreur pour refuser. */
export type ModificationRejouable<T> = (objet: T, records: readonly T[]) => T;

/**
 * Changement d'un objet dans une écriture groupée : ajout d'un nouvel objet, objet existant remplacé par sa version suivante
 * (même clé), ou objet existant retiré (purge de données expirées : seule sa clé compte).
 */
export type Changement<T> = { creer: T } | { modifier: T } | { supprimer: T };

/**
 * Écriture groupée rejouable : reçoit les enregistrements relus au moment de l'écriture (copie) et renvoie les changements ;
 * lève une erreur pour refuser (aucune écriture). Pure : elle peut être appelée plusieurs fois.
 */
export type EcritureGroupee<T> = (records: readonly T[]) => readonly Changement<T>[];

export interface ActionsCollection<T> {
  /** Ajoute l'objet donné, ou l'objet calculé par `fabrique` sur la liste relue dans l'écriture (référence, unicité). */
  creer(objet: T | FabriqueObjet<T>, options?: OptionsAction): Promise<T>;
  /** Fusionne les champs donnés, ou applique une fonction pure (rejouable en cas de conflit, liste relue en 2e argument). */
  modifier(id: string, modification: Partial<T> | ModificationRejouable<T>, options?: OptionsAction): Promise<T>;
  supprimer(id: string, options?: OptionsAction): Promise<T>;
  /**
   * Crée et modifie plusieurs objets de la collection en une seule écriture, calculée sur la liste relue (rejouée en cas de
   * conflit) ; renvoie les objets écrits dans l'ordre des changements. Une seule entrée d'annulation ; `libelle` en fonction :
   * reçoit l'identifiant du premier changement. Refus si un objet à créer existe déjà, si un objet à modifier est introuvable
   * ou si un même objet apparaît deux fois.
   */
  ecrireEnsemble(ecriture: EcritureGroupee<T>, options?: OptionsAction): Promise<T[]>;
}

interface FichierRecords {
  records: ObjetJson[];
}

/** `nomObjet` : désignation d'un objet dans les libellés (« Ticket ANO-031 »). */
export function creerActionsCollection<K extends NomCollection>(
  nom: K,
  nomObjet: (id: string) => string,
): ActionsCollection<RecordsParCollection[K]> {
  type T = RecordsParCollection[K];
  const cleDe = (o: ObjetJson): string => String(o[CLES_COLLECTIONS[nom]]);

  const ecrire = async (transformer: (records: ObjetJson[]) => ObjetJson[], motif: string | undefined) => {
    const mutation = ((d: FichierRecords) => ({ ...d, records: transformer(d.records) })) as unknown as Mutation<K>;
    const meta: MetaMutation = motif ? { motif } : {};
    const r = await depotActif().mutate(nom, mutation, meta);
    return (r.donnees as unknown as FichierRecords).records;
  };

  const trouver = (records: readonly ObjetJson[], id: string): ObjetJson => {
    const o = records.find((r) => cleDe(r) === id);
    if (!o) throw new ErreurStockage(`${nomObjet(id)} est introuvable : il a peut-être été supprimé sur un autre poste.`);
    return o;
  };

  const empilerTout = (options: OptionsAction | undefined, libelle: string, id: string, operations: readonly Operation[]) => {
    if (options?.annulable === false) return;
    const choisi = typeof options?.libelle === 'function' ? options.libelle(id) : options?.libelle;
    enregistrerAnnulation({ libelle: choisi ?? libelle, operations });
  };
  const empiler = (options: OptionsAction | undefined, libelle: string, id: string, avant: ObjetJson | null, apres: ObjetJson | null) =>
    empilerTout(options, libelle, id, [{ collection: nom, id, avant, apres }]);

  return {
    async creer(objet, options) {
      const capture: { id: string | null } = { id: null };
      const records = await ecrire((liste) => {
        // Rejouée sur la liste relue : la fabrique voit les objets écrits entre-temps par les autres postes.
        const nouveau = (typeof objet === 'function'
          ? (objet as FabriqueObjet<T>)(structuredClone(liste) as unknown as T[])
          : objet) as unknown as ObjetJson;
        const id = cleDe(nouveau);
        if (liste.some((r) => cleDe(r) === id)) throw new ErreurStockage(`${nomObjet(id)} existe déjà.`);
        capture.id = id;
        return [...liste, structuredClone(nouveau)];
      }, options?.motif);
      const id = capture.id;
      if (id === null) throw new ErreurStockage('Création interrompue : aucun objet n’a été écrit.');
      const cree = trouver(records, id);
      empiler(options, `Création : ${nomObjet(id)}`, id, null, cree);
      return cree as unknown as T;
    },

    async modifier(id, modification, options) {
      const capture: { avant: ObjetJson | null } = { avant: null };
      const records = await ecrire((liste) => {
        const actuel = trouver(liste, id);
        capture.avant = structuredClone(actuel);
        const suivant =
          typeof modification === 'function'
            ? (modification(structuredClone(actuel) as unknown as T, structuredClone(liste) as unknown as T[]) as unknown as ObjetJson)
            : { ...actuel, ...(modification as ObjetJson) };
        if (cleDe(suivant) !== id) throw new ErreurStockage(`L'identifiant de ${nomObjet(id)} ne peut pas être modifié.`);
        return liste.map((r) => (r === actuel ? suivant : r));
      }, options?.motif);
      const apres = trouver(records, id);
      if (capture.avant !== null && !egal(capture.avant, apres))
        empiler(options, `Modification : ${nomObjet(id)}`, id, capture.avant, apres);
      return apres as unknown as T;
    },

    async supprimer(id, options) {
      const capture: { supprime: ObjetJson | null } = { supprime: null };
      await ecrire((liste) => {
        const actuel = trouver(liste, id);
        capture.supprime = structuredClone(actuel);
        return liste.filter((r) => r !== actuel);
      }, options?.motif);
      const supprime = capture.supprime;
      if (supprime === null) throw new ErreurStockage(`${nomObjet(id)} est introuvable.`);
      empiler(options, `Suppression : ${nomObjet(id)}`, id, supprime, null);
      return supprime as unknown as T;
    },

    async ecrireEnsemble(ecriture, options) {
      const capture: { ids: string[]; avants: (ObjetJson | null)[]; retires: Set<string> } = { ids: [], avants: [], retires: new Set() };
      const records = await ecrire((liste) => {
        // Rejouée sur la liste relue : les changements sont recalculés sur ce que les autres postes ont écrit entre-temps.
        const changements = ecriture(structuredClone(liste) as unknown as T[]);
        const ids: string[] = [];
        const avants: (ObjetJson | null)[] = [];
        const remplaces = new Map<ObjetJson, ObjetJson>();
        const retires = new Set<ObjetJson>();
        const ajouts: ObjetJson[] = [];
        for (const c of changements) {
          const cree = 'creer' in c;
          const retire = 'supprimer' in c;
          const objet = structuredClone(cree ? c.creer : retire ? c.supprimer : c.modifier) as unknown as ObjetJson;
          const id = cleDe(objet);
          if (ids.includes(id)) throw new ErreurStockage(`${nomObjet(id)} apparaît deux fois dans la même écriture.`);
          ids.push(id);
          if (cree) {
            if (liste.some((r) => cleDe(r) === id)) throw new ErreurStockage(`${nomObjet(id)} existe déjà.`);
            avants.push(null);
            ajouts.push(objet);
          } else if (retire) {
            const actuel = trouver(liste, id);
            avants.push(structuredClone(actuel));
            retires.add(actuel);
          } else {
            const actuel = trouver(liste, id);
            avants.push(structuredClone(actuel));
            remplaces.set(actuel, objet);
          }
        }
        capture.ids = ids;
        capture.avants = avants;
        capture.retires = new Set([...retires].map(cleDe));
        return [...liste.filter((r) => !retires.has(r)).map((r) => remplaces.get(r) ?? r), ...ajouts];
      }, options?.motif);
      // Objet retiré : renvoyé tel qu'il était avant l'écriture.
      const ecrits = capture.ids.map((id, i) => (capture.retires.has(id) ? (capture.avants[i] as ObjetJson) : trouver(records, id)));
      const operations: Operation[] = [];
      capture.ids.forEach((id, i) => {
        const avant = capture.avants[i] ?? null;
        const apres = capture.retires.has(id) ? null : (ecrits[i] ?? null);
        if (avant === null || !egal(avant, apres)) operations.push({ collection: nom, id, avant, apres });
      });
      const premier = capture.ids[0];
      if (premier !== undefined && operations.length > 0) empilerTout(options, `Modification : ${nomObjet(premier)}`, premier, operations);
      return ecrits as unknown as T[];
    },
  };
}
