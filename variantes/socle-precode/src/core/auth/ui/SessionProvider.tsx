import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStockage } from '@core/app/demarrage/contexte';
import { cheminParDefaut, navigate, useRoute } from '@core/app/router';
import type { Projet, Utilisateur } from '@core/domain/types';
import { magasinIndexedDb } from '@core/storage/handleStore';
import { identifierDossier } from '@core/storage/identiteDossier';
import { creerIdentite } from '@core/storage/identite';
import { Depot } from '@core/storage/repository';
import { recordsDe, useApp } from '@core/store';
import { FsaAdapter } from '@core/storage/fsaAdapter';
import { useToast } from '@core/ui/Toast';
import { COMPTES_DEMO, LOGIN_ADMIN_DEMO, MOT_DE_PASSE_ADMIN_DEMO, MOT_DE_PASSE_DEMO } from '@/demo/comptes';
import { verifierMotDePasse } from '../crypto';
import { LIBELLES_ROLES, projetsAccessibles, roleSur } from '../domain/comptes';
import {
  attenteRestante,
  enregistrerEchec,
  enregistrerReussite,
  messageAttente,
  TENTATIVES_INITIALES,
  type EtatTentatives,
} from '../domain/tentatives';
import {
  authentifier,
  changerMotDePasse,
  compteDuJeton,
  creerPremierAdministrateur,
  effacerJeton,
  enregistrerJeton,
  lireComptes,
  lireJeton,
  nouveauJeton,
  noterConnexion,
  trouverCompte,
  type FichierComptes,
  type ResultatAuthentification,
  type StockageJetons,
} from '../session';
import { MESSAGE_ECHEC_CONNEXION } from '../domain/comptes';
import type { StorageAdapter } from '@core/storage/adapter';
import type { SessionDistante } from '@core/storage/sessionDistante';
import { ChangerMotDePassePage } from './ChangerMotDePasse';
import { CompteSecoursPage } from './CompteSecoursPage';
import { ConnexionPage, type ResultatConnexion } from './ConnexionPage';
import { ContexteSessionReact, type ContexteSession } from './contexte';
import { AucunProjet, FichierComptesInvalide } from './EcransSession';
import { PremierAdministrateurPage } from './PremierAdministrateurPage';

/** Jetons du navigateur : `sessionStorage` de l'onglet et IndexedDB du poste. */
export function stockageJetonsNavigateur(): StockageJetons {
  let onglet: Storage | null = null;
  try {
    onglet = globalThis.sessionStorage ?? null;
  } catch {
    onglet = null;
  }
  return { onglet, poste: magasinIndexedDb() };
}

type Etat =
  | { etape: 'chargement' }
  | { etape: 'invalide'; cle: FichierComptes; fichier: string; erreur: string }
  | { etape: 'premier-admin'; projets: Projet[] }
  | {
      etape: 'compte-secours';
      administrateur: Utilisateur;
      utilisateurs: Utilisateur[];
      projets: Projet[];
      login: string;
      motDePasseTemporaire: string;
    }
  | { etape: 'deconnecte'; utilisateurs: Utilisateur[]; projets: Projet[] }
  | { etape: 'changer'; utilisateurs: Utilisateur[]; projets: Projet[]; utilisateur: Utilisateur; temporaire: string }
  | { etape: 'connecte'; utilisateurs: Utilisateur[]; projets: Projet[]; utilisateur: Utilisateur };

export interface PorteSessionProps {
  children: ReactNode;
  /** Jetons de session (tests) ; navigateur par défaut. */
  stockage?: StockageJetons;
  /** Itérations PBKDF2 des nouvelles empreintes (tests uniquement). */
  iterations?: number;
  horloge?: () => number;
}

/**
 * Porte de connexion (SECURITY_BACKUP §Comptes) : rien de l'application n'est rendu sans compte connecté.
 * Premier lancement → création de l'administrateur ; mot de passe temporaire → changement obligatoire ;
 * démonstration → connexion automatique en « Admin Démo ».
 */
/**
 * Connexion par le service distant (V2, V3) : il vérifie le mot de passe ; le compte (rôles, profil) est ensuite
 * relu dans `users.json`, que le service ne sert en entier qu'une fois la session ouverte.
 */
async function authentifierDistant(
  session: SessionDistante,
  adapter: StorageAdapter,
  login: string,
  motDePasse: string,
): Promise<ResultatAuthentification & { utilisateurs?: Utilisateur[]; projets?: Projet[] }> {
  const echec = { ok: false as const, message: MESSAGE_ECHEC_CONNEXION };
  if (!(await session.ouvrir(login, motDePasse).catch(() => false))) return echec;
  const lu = await lireComptes(adapter);
  const compte = lu.ok ? trouverCompte(lu.utilisateurs, login) : undefined;
  if (!compte?.actif) {
    await session.fermer().catch(() => undefined);
    return echec;
  }
  // Avant la session, le service ne sert ni les comptes ni les projets (fiche fictive) : les listes à jour sont celles-ci.
  return { ok: true, utilisateur: compte, ...(lu.ok ? { utilisateurs: lu.utilisateurs, projets: lu.projets } : {}) };
}

export function PorteSession({ children, stockage: stockageFourni, iterations, horloge = Date.now }: PorteSessionProps) {
  const { adapter, nom: dossier, mode, changerDossier, session } = useStockage();
  const { route, emplacement } = useRoute();
  const [stockage] = useState(() => stockageFourni ?? stockageJetonsNavigateur());
  const [etat, setEtat] = useState<Etat>({ etape: 'chargement' });
  const [codeProjet, setCodeProjet] = useState<string | null>(null);
  const comptesCourants = useApp((etat) => recordsDe(etat, 'users'));
  const sessionPubliee = useApp((etat) => etat.session);
  const toast = useToast();
  const tentatives = useRef<EtatTentatives>(TENTATIVES_INITIALES);
  // Fin de l'attente imposée après 5 échecs, gardée dans l'état pour l'affichage (une ref ne se lit pas au rendu).
  const [bloqueJusqua, setBloqueJusqua] = useState<number | null>(null);
  const demo = mode === 'demo';
  const optionsEcriture = useMemo(() => ({ ...(iterations ? { iterations } : {}), horloge }), [iterations, horloge]);
  const identiteDossier = useMemo(
    () =>
      adapter instanceof FsaAdapter
        ? identifierDossier(adapter.racine, stockage.poste)
        : Promise.resolve({ ok: true as const, id: `memoire:${dossier}` }),
    [adapter, dossier, stockage],
  );

  const ouvrirSession = useCallback(
    (utilisateurs: Utilisateur[], projets: Projet[], utilisateur: Utilisateur) => {
      setCodeProjet(null);
      setEtat({ etape: 'connecte', utilisateurs, projets, utilisateur });
      if (!demo) noterConnexion(adapter, utilisateur, { horloge }).catch(() => undefined);
    },
    [adapter, demo, horloge],
  );

  const charger = useCallback(async () => {
    const lu = await lireComptes(adapter);
    if (!lu.ok) return setEtat({ etape: 'invalide', cle: lu.cle, fichier: lu.fichier, erreur: lu.erreur.message });
    if (lu.utilisateurs.length === 0) return setEtat({ etape: 'premier-admin', projets: lu.projets });
    if (demo) {
      const admin = trouverCompte(lu.utilisateurs, LOGIN_ADMIN_DEMO);
      if (admin?.actif) return ouvrirSession(lu.utilisateurs, lu.projets, admin);
      return setEtat({ etape: 'deconnecte', utilisateurs: lu.utilisateurs, projets: lu.projets });
    }
    const identite = await identiteDossier;
    if (!identite.ok) {
      await effacerJeton(stockage);
      return setEtat({ etape: 'deconnecte', utilisateurs: lu.utilisateurs, projets: lu.projets });
    }
    const jeton = await lireJeton(stockage, identite.id, horloge());
    // Service distant (V2, V3) : sans session ouverte côté serveur, le jeton local ne suffit pas.
    const compte = session && !session.ouverte() ? null : compteDuJeton(lu.utilisateurs, jeton);
    if (compte && !compte.doitChangerMotDePasse) {
      return setEtat({ etape: 'connecte', utilisateurs: lu.utilisateurs, projets: lu.projets, utilisateur: compte });
    }
    if (jeton) await effacerJeton(stockage, identite.id);
    setEtat({ etape: 'deconnecte', utilisateurs: lu.utilisateurs, projets: lu.projets });
  }, [adapter, demo, identiteDossier, stockage, horloge, ouvrirSession, session]);

  useEffect(() => {
    // Chargement asynchrone des comptes : l'état « chargement » fait partie de la tâche lancée.
    void (async () => {
      setEtat({ etape: 'chargement' });
      try {
        await charger();
      } catch (e: unknown) {
        setEtat({ etape: 'invalide', cle: 'users', fichier: '_admin/users.json', erreur: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, [charger]);

  const deconnecter = useCallback(async () => {
    if (session) await session.fermer().catch(() => undefined);
    if (!demo) {
      const identite = await identiteDossier;
      const resultat = await effacerJeton(stockage, identite.ok ? identite.id : undefined);
      if (!resultat.poste) {
        toast.afficher({
          message: 'La reconnexion mémorisée n’a pas pu être effacée du stockage local de ce navigateur.',
          ton: 'erreur',
          duree: 0,
        });
      }
    }
    const lu = await lireComptes(adapter);
    if (!lu.ok) {
      setEtat({ etape: 'invalide', cle: lu.cle, fichier: lu.fichier, erreur: lu.erreur.message });
    } else {
      setEtat({ etape: 'deconnecte', utilisateurs: lu.utilisateurs, projets: lu.projets });
    }
    navigate({ nom: 'connexion' });
  }, [adapter, demo, identiteDossier, stockage, toast, session]);

  // Une fois connecté, la route « connexion » n'a plus d'objet.
  useEffect(() => {
    if (etat.etape === 'connecte' && route.nom === 'connexion') navigate(cheminParDefaut(), emplacement.query, { remplacer: true });
  }, [etat.etape, route.nom, emplacement.query]);

  const connecter = useCallback(
    async (login: string, motDePasse: string, resterConnecte: boolean): Promise<ResultatConnexion> => {
      if (etat.etape !== 'deconnecte') return { ok: false, message: 'Connexion indisponible.', bloqueJusqua: null };
      const attente = attenteRestante(tentatives.current, horloge());
      if (attente > 0) return { ok: false, message: messageAttente(attente), bloqueJusqua: tentatives.current.bloqueJusqua };
      const r = session
        ? await authentifierDistant(session, adapter, login, motDePasse)
        : await authentifier(etat.utilisateurs, login, motDePasse);
      if (!r.ok) {
        tentatives.current = enregistrerEchec(tentatives.current, horloge());
        setBloqueJusqua(tentatives.current.bloqueJusqua);
        const bloque = tentatives.current.bloqueJusqua;
        const enAttente = bloque !== null && bloque > horloge();
        return { ok: false, message: enAttente ? messageAttente(bloque - horloge()) : r.message, bloqueJusqua: enAttente ? bloque : null };
      }
      tentatives.current = enregistrerReussite();
      setBloqueJusqua(null);
      const lu = r as { utilisateurs?: Utilisateur[]; projets?: Projet[] };
      const utilisateurs = lu.utilisateurs ?? etat.utilisateurs;
      const projets = lu.projets ?? etat.projets;
      if (r.utilisateur.doitChangerMotDePasse) {
        setEtat({ ...etat, utilisateurs, projets, etape: 'changer', utilisateur: r.utilisateur, temporaire: motDePasse });
        return { ok: true };
      }
      if (!demo) {
        const identite = await identiteDossier;
        if (identite.ok) {
          const resultat = await enregistrerJeton(
            stockage,
            nouveauJeton(r.utilisateur.login, identite.id, resterConnecte, horloge(), r.utilisateur.versionAuthentification ?? 'legacy'),
          );
          if (resterConnecte && !resultat.poste) {
            toast.afficher({
              message: 'La reconnexion automatique n’a pas pu être mémorisée dans IndexedDB sur ce poste.',
              ton: 'info',
              duree: 0,
            });
          } else if (!resterConnecte && !resultat.poste) {
            toast.afficher({
              message: 'La reconnexion précédente n’a pas pu être effacée du stockage local de ce navigateur.',
              ton: 'erreur',
              duree: 0,
            });
          }
        } else if (resterConnecte) {
          toast.afficher({
            message: `La reconnexion automatique n’a pas été mémorisée. ${identite.erreur}`,
            ton: 'info',
            duree: 0,
          });
        }
      }
      ouvrirSession(utilisateurs, projets, r.utilisateur);
      return { ok: true };
    },
    [etat, demo, stockage, identiteDossier, horloge, ouvrirSession, toast, session, adapter],
  );

  const reconnecterAdminDemo = useCallback(() => {
    if (etat.etape !== 'deconnecte') return;
    const admin = trouverCompte(etat.utilisateurs, LOGIN_ADMIN_DEMO);
    if (admin?.actif) ouvrirSession(etat.utilisateurs, etat.projets, admin);
  }, [etat, ouvrirSession]);

  const changerMdp = useCallback(
    async (actuel: string, nouveau: string) => {
      if (etat.etape !== 'connecte' && etat.etape !== 'changer') throw new Error('Aucun compte connecté.');
      if (session?.changerMotDePasse) await session.changerMotDePasse(etat.utilisateur.login, actuel, nouveau);
      else if (!(await verifierMotDePasse(actuel, etat.utilisateur))) throw new Error('Le mot de passe actuel est incorrect.');
      const maj = await changerMotDePasse(adapter, etat.utilisateur, nouveau, optionsEcriture);
      const utilisateurs = etat.utilisateurs.map((u) => (u.login === maj.login ? maj : u));
      if (etat.etape === 'changer') {
        if (!demo) {
          const identite = await identiteDossier;
          if (identite.ok) {
            await enregistrerJeton(
              stockage,
              nouveauJeton(maj.login, identite.id, false, horloge(), maj.versionAuthentification ?? 'legacy'),
            );
          }
        }
        ouvrirSession(utilisateurs, etat.projets, maj);
      } else {
        setEtat({ ...etat, utilisateurs, utilisateur: maj });
      }
    },
    [etat, adapter, optionsEcriture, demo, stockage, identiteDossier, horloge, ouvrirSession, session],
  );

  const creerAdmin = useCallback(
    async (saisie: { nom: string; login: string; motDePasse: string }) => {
      // Service distant où le compte existe déjà (V3) : la session s'ouvre d'abord, avec le même identifiant.
      if (session?.preparerInstallation && !(await session.preparerInstallation(saisie.login, saisie.motDePasse))) {
        throw new Error(
          'Ce compte n’existe pas encore dans le service d’authentification, ou son mot de passe est différent : créez-le d’abord avec le même identifiant et le même mot de passe.',
        );
      }
      const creation = await creerPremierAdministrateur(adapter, saisie, optionsEcriture);
      // Service distant (V2) : la session est ouverte avec le compte qui vient d'être créé.
      if (session && !session.preparerInstallation && !(await session.ouvrir(creation.administrateur.login, saisie.motDePasse))) {
        throw new Error('Compte créé, mais le service distant refuse la connexion : vérifiez le compte côté serveur.');
      }
      const projets = etat.etape === 'premier-admin' ? etat.projets : [];
      setCodeProjet(null);
      setEtat({
        etape: 'compte-secours',
        administrateur: creation.administrateur,
        utilisateurs: [creation.administrateur, creation.compteSecours.utilisateur],
        projets,
        login: creation.compteSecours.login,
        motDePasseTemporaire: creation.compteSecours.motDePasseTemporaire,
      });
    },
    [adapter, optionsEcriture, etat, session],
  );

  const continuerApresSecours = useCallback(async () => {
    if (etat.etape !== 'compte-secours') return;
    const identite = await identiteDossier;
    if (identite.ok) {
      await enregistrerJeton(
        stockage,
        nouveauJeton(etat.administrateur.login, identite.id, false, horloge(), etat.administrateur.versionAuthentification ?? 'legacy'),
      );
    }
    ouvrirSession(etat.utilisateurs, etat.projets, etat.administrateur);
  }, [etat, identiteDossier, stockage, horloge, ouvrirSession]);

  const restaurer = useCallback(
    async (cle: FichierComptes) => {
      const depot = new Depot({ adapter, dossierProjet: '', identite: creerIdentite('poste', 'Poste non connecté'), horloge });
      await depot.restaurerDerniereCopie(cle);
      await charger();
    },
    [adapter, horloge, charger],
  );

  const verifierMdp = useCallback(
    async (motDePasse: string) => {
      if (etat.etape !== 'connecte') return false;
      if (session) return session.ouvrir(etat.utilisateur.login, motDePasse).catch(() => false);
      return verifierMotDePasse(motDePasse, etat.utilisateur);
    },
    [etat, session],
  );

  const contexte = useMemo<ContexteSession | null>(() => {
    if (etat.etape !== 'connecte') return null;
    const accessibles = projetsAccessibles(etat.utilisateur, etat.projets);
    const projet = accessibles.find((p) => p.code === codeProjet) ?? accessibles[0];
    if (!projet) return null;
    const role = roleSur(etat.utilisateur, projet.code);
    if (!role) return null;
    const compteCourant =
      sessionPubliee.utilisateur === etat.utilisateur.login && sessionPubliee.codeProjet === projet.code
        ? comptesCourants.find((compte) => compte.login === etat.utilisateur.login)
        : undefined;
    // Les coordonnées suivent le dépôt ; l'authentification reste celle de la session ouverte.
    const utilisateur = compteCourant
      ? {
          ...etat.utilisateur,
          personneId: compteCourant.personneId,
          profilsProjet: compteCourant.profilsProjet,
        }
      : etat.utilisateur;
    return {
      utilisateur,
      projets: accessibles,
      projet,
      role,
      choisirProjet: setCodeProjet,
      deconnecter,
      changerMotDePasse: changerMdp,
      verifierMotDePasse: verifierMdp,
    };
  }, [etat, codeProjet, deconnecter, changerMdp, verifierMdp, comptesCourants, sessionPubliee]);

  switch (etat.etape) {
    case 'chargement':
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg text-[14px] text-muted" data-testid="chargement-session">
          Ouverture de la session…
        </div>
      );
    case 'invalide':
      return (
        <FichierComptesInvalide
          cle={etat.cle}
          fichier={etat.fichier}
          erreur={etat.erreur}
          onRestaurer={() => restaurer(etat.cle)}
          onChangerDossier={changerDossier}
        />
      );
    case 'premier-admin':
      return <PremierAdministrateurPage dossier={dossier} onCreer={creerAdmin} onChangerDossier={changerDossier} />;
    case 'compte-secours':
      return (
        <CompteSecoursPage
          login={etat.login}
          motDePasseTemporaire={etat.motDePasseTemporaire}
          onContinuer={() => void continuerApresSecours()}
        />
      );
    case 'deconnecte':
      return (
        <ConnexionPage
          projet={etat.projets.find((p) => p.actif)?.nom ?? null}
          dossier={dossier}
          onChangerDossier={changerDossier}
          onConnecter={connecter}
          bloqueJusqua={bloqueJusqua !== null && bloqueJusqua > horloge() ? bloqueJusqua : null}
          horloge={horloge}
          {...(demo
            ? {
                demo: {
                  comptes: COMPTES_DEMO.map((c) => ({ ...c })),
                  motDePasse: MOT_DE_PASSE_DEMO,
                  motDePasseAdmin: MOT_DE_PASSE_ADMIN_DEMO,
                  onReconnecter: reconnecterAdminDemo,
                },
              }
            : {})}
        />
      );
    case 'changer':
      return (
        <ChangerMotDePassePage nom={etat.utilisateur.nom} temporaire={etat.temporaire} onValider={changerMdp} onDeconnecter={deconnecter} />
      );
    case 'connecte':
      if (!contexte) return <AucunProjet nom={etat.utilisateur.nom} onDeconnecter={deconnecter} />;
      return <ContexteSessionReact.Provider value={contexte}>{children}</ContexteSessionReact.Provider>;
  }
}

/** Libellé du rôle courant (« Chef de projet ») pour le pied du menu. */
export function libelleRole(session: Pick<ContexteSession, 'role'>): string {
  return LIBELLES_ROLES[session.role];
}
