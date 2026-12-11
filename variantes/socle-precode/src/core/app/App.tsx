import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { droitDeRoute, peut, routeAutorisee } from '@core/auth/permissions';
import { personneDeUtilisateur } from '@core/auth/domain/profils';
import { voitDonneesProjet } from '@core/auth/domain/comptes';
import { DialogueMotDePasse } from '@core/auth/ui/ChangerMotDePasse';
import { useSession } from '@core/auth/ui/contexte';
import { AccesRefuse } from '@core/auth/ui/EcransSession';
import { libelleRole, PorteSession } from '@core/auth/ui/SessionProvider';
import { Demarrage } from '@core/app/demarrage/Demarrage';
import { ContexteStockageReact } from '@core/app/demarrage/contexte';
import { DATE_DEMO } from '@/demo/amorcage';
import { registreActif, type EntreeMenuEnregistree } from '@core/registry';
import { Icon, ToastProvider, useToast } from '@core/ui';
import { aujourdhuiCourant, definirContexte, suivreAujourdhui, viderAnnulation } from '@core/store';
import { CommandPalette } from './CommandPalette';
import { useAnnulation } from './annulation';
import { BandeauxDepot } from './BandeauxDepot';
import { SynchroApparence } from '@core/apparence/ui/SynchroApparence';
import { ContexteShellReact, type ContexteShell } from './contexte';
import { DepotProvider, useDepot } from './DepotProvider';
import { PageIntrouvable } from './PageIntrouvable';
import { useRaccourcisGlobaux, type ActionRaccourci } from './raccourcis';
import { cheminParDefaut, navigate, parseHash, resoudreRoute, useRoute, type Route } from './router';
import { Shell } from './Shell';
import { datationDeSession, texteFil, type DonneesShell } from './shellData';
import { ThemeProvider } from './ThemeProvider';
import { MAQUETTE, NOM_APPLICATION } from '@core/app/marque';
import { BandeauMaquette } from './BandeauMaquette';

/** Écran de la route, fourni par le module qui la déclare dans le registre. */
function contenuDe(route: Route): ReactNode {
  const definition = registreActif().routes.find((r) => r.nom === route.nom);
  if (!definition) return <PageIntrouvable chemin={route.chemin ?? '/'} />;
  const Ecran = definition.ecran;
  return <Ecran route={route} />;
}

/** Coquille alimentée par l'état de synchronisation du dépôt. */
function ShellDuDepot({ donnees, onChoisirTheme, ...props }: Parameters<typeof Shell>[0] & { donnees: DonneesShell }) {
  const etat = useDepot();
  const avecSynchro = useMemo(() => (etat ? { ...donnees, synchro: etat.synchro } : donnees), [donnees, etat]);
  return <Shell donnees={avecSynchro} onChoisirTheme={onChoisirTheme} {...props} />;
}

function Application() {
  const { route, emplacement } = useRoute();
  const session = useSession();
  const { afficher } = useToast();
  const [dialogueMotDePasse, setDialogueMotDePasse] = useState(false);
  const [paletteOuverte, setPaletteOuverte] = useState(false);
  // Démonstration : date figée pour toute la session (`?today=`, lu au démarrage seulement, sinon la date de référence des
  // données). Dossier réel : date du poste, qui suit le changement de jour ; `?today=` y est ignoré.
  const stockage = useContext(ContexteStockageReact);
  const [datation] = useState(() => datationDeSession(stockage?.mode ?? null, emplacement.query.today, DATE_DEMO));
  const [aujourdHui, setAujourdHui] = useState(datation.date);
  // Le dépôt garde la date d'ouverture (instantané quotidien) : la changer le rechargerait.
  const dateOuverture = datation.date;
  const [presentation, setPresentation] = useState(false);
  const refRecherche = useRef<HTMLInputElement>(null);

  const { utilisateur, projet, projets } = session;
  const commandesAnnulation = useAnnulation();

  useEffect(() => {
    definirContexte({
      utilisateur: utilisateur.login,
      codeProjet: projet.code,
      personneId: personneDeUtilisateur(utilisateur, projet.code),
      aujourdhui: aujourdHui,
      dateDuPoste: datation.dateDuPoste,
    });
  }, [utilisateur, projet.code, aujourdHui, datation.dateDuPoste]);

  // Date du poste : relue chaque minute et au retour sur l'onglet (un poste reste ouvert des jours) ; les actions datées la
  // relisent en plus au moment même (`aujourdhuiCourant`).
  useEffect(() => {
    if (!datation.dateDuPoste) return;
    const suivre = () => setAujourdHui(aujourdhuiCourant());
    const minute = setInterval(suivre, 60_000);
    document.addEventListener('visibilitychange', suivre);
    window.addEventListener('focus', suivre);
    const desabonner = suivreAujourdhui(setAujourdHui);
    return () => {
      clearInterval(minute);
      document.removeEventListener('visibilitychange', suivre);
      window.removeEventListener('focus', suivre);
      desabonner();
    };
  }, [datation.dateDuPoste]);

  // Les modifications d'un autre compte ou d'un autre projet ne s'annulent pas.
  useEffect(() => viderAnnulation, [utilisateur.login, projet.code]);

  const donnees = useMemo<DonneesShell>(
    () => ({
      aujourdHui,
      synchro: { etat: 'ok', libelle: 'Chargement du dossier…' },
      projet: { code: projet.code, nom: projet.nom },
      projets: projets.map((p) => ({ code: p.code, nom: p.nom })),
      utilisateur: { nom: utilisateur.nom, role: libelleRole(session), login: utilisateur.login },
    }),
    [aujourdHui, projet, projets, utilisateur, session],
  );

  const entreeVisible = useCallback(
    (entree: EntreeMenuEnregistree) => {
      const nom = resoudreRoute(parseHash(entree.chemin)).nom;
      // Sans les données du projet (rôle Qualité), seuls les écrans protégés par un droit qu'il détient restent ouverts.
      if (!voitDonneesProjet(utilisateur, projet.code) && droitDeRoute(nom) === undefined) return false;
      return routeAutorisee(utilisateur, projet.code, nom);
    },
    [utilisateur, projet.code],
  );

  const definirPresentation = useCallback((actif: boolean) => {
    setPresentation(actif);
    const racine = document.documentElement;
    if (actif) {
      racine.setAttribute('data-presentation', '');
      racine.requestFullscreen?.().catch(() => undefined);
    } else {
      racine.removeAttribute('data-presentation');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const surSortiePleinEcran = () => {
      if (!document.fullscreenElement && document.documentElement.hasAttribute('data-presentation')) {
        definirPresentation(false);
      }
    };
    document.addEventListener('fullscreenchange', surSortiePleinEcran);
    return () => document.removeEventListener('fullscreenchange', surSortiePleinEcran);
  }, [definirPresentation]);

  const basculerPresentation = useCallback(() => definirPresentation(!presentation), [definirPresentation, presentation]);

  const surRaccourci = useCallback(
    (action: ActionRaccourci) => {
      if (route.nom === 'connexion') return;
      switch (action) {
        case 'recherche':
          refRecherche.current?.focus();
          refRecherche.current?.select();
          break;
        case 'palette':
          setPaletteOuverte(true);
          break;
        case 'gantt':
        case 'kanban': {
          const raccourci = registreActif().raccourcis.find((r) => r.action === action);
          if (raccourci) navigate({ nom: raccourci.route });
          break;
        }
        case 'presentation':
          basculerPresentation();
          break;
        case 'annuler':
          void commandesAnnulation.annuler();
          break;
        case 'retablir':
          void commandesAnnulation.retablir();
          break;
        case 'echap':
          if (presentation) definirPresentation(false);
          else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          break;
      }
    },
    [route.nom, basculerPresentation, definirPresentation, presentation, commandesAnnulation],
  );
  useRaccourcisGlobaux(surRaccourci);

  useEffect(() => {
    const titre = route.nom === 'connexion' ? 'Connexion' : donnees.projet.code;
    document.title = `${NOM_APPLICATION} · ${titre}`;
  }, [route.nom, donnees.projet.code]);

  const contexte = useMemo<ContexteShell>(
    () => ({
      fil: texteFil(donnees.projet.code, donnees.aujourdHui),
      presentation,
      basculerPresentation,
      refRecherche,
    }),
    [donnees.projet.code, donnees.aujourdHui, presentation, basculerPresentation],
  );

  // Rôle Qualité (v22.2) : ni les données du projet ni ses écrans ; on l'envoie sur le premier écran qu'il peut ouvrir.
  const donneesProjet = voitDonneesProjet(utilisateur, projet.code);
  const autorise = routeAutorisee(utilisateur, projet.code, route.nom) && (donneesProjet || droitDeRoute(route.nom) !== undefined);
  const premierEcran = donneesProjet ? undefined : registreActif().menu.find(entreeVisible)?.chemin;
  useEffect(() => {
    if (route.nom !== 'connexion' && !autorise && premierEcran) navigate(premierEcran, {}, { remplacer: true });
  }, [route.nom, autorise, premierEcran]);

  // La porte de session renvoie aussitôt vers l'écran par défaut.
  if (route.nom === 'connexion') return null;

  return (
    <ContexteShellReact.Provider value={contexte}>
      <DepotProvider
        codeProjet={projet.code}
        aujourdhui={dateOuverture}
        identite={{ user: utilisateur.login, nom: utilisateur.nom }}
        peutForcer={peut(utilisateur, projet.code, 'donnees.verrous')}
        peutRestaurer={peut(utilisateur, projet.code, 'donnees.restaurer')}
        racineSeulement={!donneesProjet}
      >
        <ShellDuDepot
          route={route}
          donnees={donnees}
          presentation={presentation}
          onChoisirProjet={session.choisirProjet}
          onDeconnexion={session.deconnecter}
          onChangerMotDePasse={() => setDialogueMotDePasse(true)}
          entreeVisible={entreeVisible}
        >
          {MAQUETTE ? <BandeauMaquette /> : null}
          <BandeauxDepot />
          <SynchroApparence />
          <div key={emplacement.chemin} className="animate-fondu">
            {autorise ? contenuDe(route) : <AccesRefuse />}
          </div>
        </ShellDuDepot>
        <CommandPalette ouvert={paletteOuverte} onFermer={() => setPaletteOuverte(false)} onNaviguer={navigate} />
      </DepotProvider>
      <DialogueMotDePasse
        ouvert={dialogueMotDePasse}
        onFermer={() => setDialogueMotDePasse(false)}
        onValider={async (actuel, nouveau) => {
          await session.changerMotDePasse(actuel, nouveau);
          afficher({ ton: 'succes', message: 'Mot de passe modifié.' });
        }}
      />
      {presentation && (
        <button
          type="button"
          onClick={() => definirPresentation(false)}
          className="fixed bottom-5 right-5 z-40 inline-flex min-h-10 items-center gap-2 rounded-ctl border border-line-strong bg-surface px-3.5 text-[14px] font-medium text-ink-2 shadow-pop hover:bg-surface-hover"
          data-testid="quitter-presentation"
        >
          <Icon nom="fermer" taille={16} epaisseur={2} />
          Quitter la présentation (Échap)
        </button>
      )}
    </ContexteShellReact.Provider>
  );
}

/** Hash vide → page d'accueil (tableau de bord), y compris pendant les écrans de démarrage. */
function RedirectionParDefaut() {
  const { emplacement } = useRoute();
  useEffect(() => {
    if (emplacement.chemin === '' || emplacement.chemin === '/') {
      navigate(cheminParDefaut(), emplacement.query, { remplacer: true });
    }
  }, [emplacement]);
  return null;
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <RedirectionParDefaut />
        <Demarrage>
          <PorteSession>
            <Application />
          </PorteSession>
        </Demarrage>
      </ToastProvider>
    </ThemeProvider>
  );
}
