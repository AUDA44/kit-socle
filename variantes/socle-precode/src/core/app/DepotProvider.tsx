/**
 * Fournit le dépôt (`Depot`) du projet courant à l'application : contrôle d'intégrité au démarrage,
 * synchronisation toutes les 15 s, état des bandeaux (verrou occupé, fichier invalide, changements reçus)
 * et libellé de synchronisation du menu.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStockage } from '@core/app/demarrage/contexte';
import type { Projet } from '@core/domain/types';
import { dureeLisible, ErreurStockage } from '@core/storage/errors';
import { creerIdentite, nomCourt, type Identite } from '@core/storage/identite';
import { analyserFichier, cheminFichier, clesRacine, Depot, type CleFichier } from '@core/storage/repository';
import { Synchronisation, type ResumeChangements } from '@core/storage/sync';
import { brancherDepot } from '@core/store';
import { Instantanes } from '@core/storage/snapshots';
import type { StorageAdapter } from '@core/storage/adapter';
import type { CopieFichier } from '@core/storage/backups';
import type { ContenuVerrou } from '@core/storage/locks';
import { dateDuJour, type EtatSynchro } from './shellData';

/** Identité provisoire tant que la connexion (T06) n'existe pas. */
export const IDENTITE_PROVISOIRE = { user: 'invite', nom: 'Invité' } as const;

export interface FichierInvalide {
  cle: CleFichier;
  fichier: string;
  erreur: Error;
  /** Dernière copie valide proposée (`null` : aucune ; `undefined` : recherche en cours). */
  copie: CopieFichier | null | undefined;
}

export interface VerrouBloquant {
  cle: CleFichier;
  fichier: string;
  message: string;
}

export interface AttenteVerrou {
  fichier: string;
  verrou: ContenuVerrou | null;
}

export interface EtatDepot {
  depot: Depot | null;
  attente: AttenteVerrou | null;
  verrou: VerrouBloquant | null;
  invalides: FichierInvalide[];
  changements: ResumeChangements | null;
  synchro: { etat: EtatSynchro; libelle: string };
  /** Droit « donnees.verrous » : forcer le déverrouillage. */
  peutForcer: boolean;
  /** Droit « donnees.restaurer » : restaurer la dernière copie d'un fichier illisible. */
  peutRestaurer: boolean;
  forcerDeverrouillage: (cle: CleFichier) => Promise<void>;
  restaurer: (cle: CleFichier) => Promise<CopieFichier>;
  fermerVerrou: () => void;
  fermerChangements: () => void;
}

const ContexteDepotReact = createContext<EtatDepot | null>(null);

/** Dépôt du projet courant ; `null` en dehors de `<DepotProvider>`. */
export function useDepot(): EtatDepot | null {
  return useContext(ContexteDepotReact);
}

/** Projet à ouvrir : celui demandé s'il existe, sinon le premier projet actif de `projets.json`. */
export async function projetCourant(adapter: StorageAdapter, code: string): Promise<Pick<Projet, 'code' | 'dossier'>> {
  const parDefaut = { code, dossier: `projets/${code}` };
  try {
    const lu = await adapter.readText(cheminFichier('projets', ''));
    if (!lu) return parDefaut;
    const projets = analyserFichier('projets', lu.text, 'projets.json').records;
    return projets.find((p) => p.code === code) ?? projets.find((p) => p.actif) ?? parDefaut;
  } catch {
    return parDefaut;
  }
}

/** « Dossier partagé · synchro il y a 8 s ». */
export function libelleSynchro(
  mode: 'dossier' | 'demo',
  derniere: number | null,
  erreur: string | null,
  attente: AttenteVerrou | null,
  maintenant: number,
): { etat: EtatSynchro; libelle: string } {
  if (attente) return { etat: 'attente', libelle: `En attente du verrou de ${attente.fichier}…` };
  if (mode === 'demo') return { etat: 'demo', libelle: 'Démonstration · données en mémoire' };
  if (erreur) return { etat: 'erreur', libelle: 'Dossier inaccessible · nouvel essai dans 15 s' };
  if (derniere === null) return { etat: 'ok', libelle: 'Dossier partagé · synchronisé' };
  return { etat: 'ok', libelle: `Dossier partagé · synchro il y a ${dureeLisible(maintenant - derniere)}` };
}

export interface DepotProviderProps {
  codeProjet: string;
  /** Jour courant `YYYY-MM-DD` (déclenche l'instantané quotidien) ; par défaut, le jour local. */
  aujourdhui?: string;
  identite?: Pick<Identite, 'user' | 'nom'>;
  peutForcer?: boolean;
  peutRestaurer?: boolean;
  /** Fichiers communs seulement, sans les données du projet (compte au rôle Qualité, v22.2). */
  racineSeulement?: boolean;
  children: ReactNode;
}

export function DepotProvider({
  codeProjet,
  aujourdhui = dateDuJour(undefined),
  identite = IDENTITE_PROVISOIRE,
  peutForcer = true,
  peutRestaurer = true,
  racineSeulement = false,
  children,
}: DepotProviderProps) {
  const { adapter, mode } = useStockage();
  const [depot, setDepot] = useState<Depot | null>(null);
  const [attente, setAttente] = useState<AttenteVerrou | null>(null);
  const [verrou, setVerrou] = useState<VerrouBloquant | null>(null);
  const [invalides, setInvalides] = useState<FichierInvalide[]>([]);
  const [changements, setChangements] = useState<ResumeChangements | null>(null);
  const [derniere, setDerniere] = useState<number | null>(null);
  const [erreurSynchro, setErreurSynchro] = useState<string | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const { user, nom } = identite;

  useEffect(() => {
    let actif = true;
    let arreter: () => void = () => undefined;
    void (async () => {
      const projet = await projetCourant(adapter, codeProjet);
      if (!actif) return;
      const d = new Depot({ adapter, dossierProjet: projet.dossier, identite: creerIdentite(user, nom) });
      const nomDe = (login: string) => {
        const u = d.enCache('users')?.records.find((r) => r.login === login);
        return u ? nomCourt(u.nom) : login;
      };

      const signalerInvalide = (cle: CleFichier, erreur: Error) => {
        setInvalides((liste) => [...liste.filter((i) => i.cle !== cle), { cle, fichier: d.fichier(cle), erreur, copie: undefined }]);
        d.derniereCopieValide(cle).then(
          (copie) => actif && setInvalides((liste) => liste.map((i) => (i.cle === cle ? { ...i, copie } : i))),
          () => actif && setInvalides((liste) => liste.map((i) => (i.cle === cle ? { ...i, copie: null } : i))),
        );
      };
      const retirerInvalide = (cle: CleFichier) => setInvalides((liste) => liste.filter((i) => i.cle !== cle));

      // L'indicateur d'attente disparaît dès que les tours d'attente (toutes les 250 ms) cessent.
      let finAttente: ReturnType<typeof setTimeout> | null = null;
      const desabonner = d.on((e) => {
        if (!actif) return;
        switch (e.type) {
          case 'verrou-attente':
            setAttente({ fichier: e.fichier, verrou: e.verrou });
            if (finAttente !== null) clearTimeout(finAttente);
            finAttente = setTimeout(() => actif && setAttente(null), 1_000);
            break;
          case 'verrou-occupe':
            setAttente(null);
            setVerrou({ cle: e.cle, fichier: e.erreur.fichier, message: e.erreur.message });
            break;
          case 'ecrit':
            setAttente(null);
            setVerrou((v) => (v?.cle === e.cle ? null : v));
            break;
          case 'deverrouille':
            setVerrou((v) => (v?.cle === e.cle ? null : v));
            break;
          case 'invalide':
            signalerInvalide(e.cle, e.erreur);
            break;
          case 'charge':
          case 'restaure':
            retirerInvalide(e.cle);
            break;
          case 'externe':
            break;
        }
      });

      await d.chargerTout(racineSeulement ? clesRacine() : undefined);
      if (!actif) {
        desabonner();
        return;
      }

      const debrancher = brancherDepot(d);
      const sync = new Synchronisation({
        depot: d,
        nomDe,
        onChangements: (resume) => actif && setChangements(resume),
        onVerification: (etat) => {
          if (!actif) return;
          setDerniere(etat.derniere);
          setErreurSynchro(etat.erreur);
        },
      });
      sync.demarrer();
      setDerniere(Date.now());
      setDepot(d);
      // Instantané quotidien en arrière-plan : n'empêche ni l'affichage ni le travail ; un échec sera retenté
      // au prochain démarrage (le marqueur du jour est retiré).
      if (!racineSeulement) void new Instantanes(d).quotidien(aujourdhui).catch(() => undefined);
      arreter = () => {
        sync.arreter();
        desabonner();
        debrancher();
        if (finAttente !== null) clearTimeout(finAttente);
      };
    })();
    return () => {
      actif = false;
      arreter();
      setDepot(null);
      setAttente(null);
      setVerrou(null);
      setInvalides([]);
      setChangements(null);
    };
  }, [adapter, codeProjet, user, nom, aujourdhui, racineSeulement]);

  useEffect(() => {
    const minuterie = setInterval(() => setMaintenant(Date.now()), 5_000);
    return () => clearInterval(minuterie);
  }, []);

  const forcerDeverrouillage = useCallback(
    async (cle: CleFichier) => {
      if (!depot) return;
      await depot.forceUnlock(cle, 'Déverrouillage forcé depuis le bandeau');
      setVerrou(null);
    },
    [depot],
  );

  const restaurer = useCallback(
    async (cle: CleFichier) => {
      if (!depot) throw new ErreurStockage('Le dossier n’est pas encore chargé.');
      return depot.restaurerDerniereCopie(cle);
    },
    [depot],
  );

  const fermerVerrou = useCallback(() => setVerrou(null), []);
  const fermerChangements = useCallback(() => setChangements(null), []);

  const valeur = useMemo<EtatDepot>(
    () => ({
      depot,
      attente,
      verrou,
      invalides,
      changements,
      synchro: libelleSynchro(mode, derniere, erreurSynchro, attente, maintenant),
      peutForcer,
      peutRestaurer,
      forcerDeverrouillage,
      restaurer,
      fermerVerrou,
      fermerChangements,
    }),
    [
      depot,
      attente,
      verrou,
      invalides,
      changements,
      mode,
      derniere,
      erreurSynchro,
      maintenant,
      peutForcer,
      peutRestaurer,
      forcerDeverrouillage,
      restaurer,
      fermerVerrou,
      fermerChangements,
    ],
  );

  return <ContexteDepotReact.Provider value={valeur}>{children}</ContexteDepotReact.Provider>;
}

/** Message affichable d'une erreur de dépôt (les erreurs de stockage sont déjà rédigées en français). */
export function messageErreur(e: unknown): string {
  if (e instanceof ErreurStockage) return e.message;
  return 'L’opération a échoué. Réessayez ; si le problème persiste, prévenez l’administrateur.';
}
