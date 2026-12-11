import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cheminParDefaut, navigate, useRoute } from '@core/app/router';
import { creerAdaptateurDemo, definirModeDemo, modeDemoActif } from '@/demo/amorcage';
import type { SaisieProjet } from '@core/domain/projets';
import type { FenetreAvecSelecteur } from '@core/storage/fsaAdapter';
import { HandleStore, magasinIndexedDb } from '@core/storage/handleStore';
import { ContexteStockageReact, type ContexteStockage } from './contexte';
import {
  autoriserAcces,
  choisirDossier,
  demarrer,
  initialiser,
  messageErreur,
  type DependancesDemarrage,
  type EtatDemarrage,
} from './acces';
import { AssistantInitialisation, EcranAutoriser, EcranChoisirDossier, EcranIncompatible, EcranVerification } from './Ecrans';

type Etat = EtatDemarrage | { etape: 'demo'; contexte: Omit<ContexteStockage, 'quitterDemo' | 'changerDossier'> };

export function dependancesNavigateur(): DependancesDemarrage {
  return {
    fenetre: window as unknown as FenetreAvecSelecteur,
    magasin: new HandleStore(magasinIndexedDb()),
    maintenant: () => new Date().toISOString(),
  };
}

export interface DemarrageProps {
  /** Injection pour les tests ; par défaut : navigateur courant et IndexedDB. */
  dependances?: DependancesDemarrage;
  children: ReactNode;
}

/**
 * Porte d'entrée de l'application (SPEC §0) : accès au dossier partagé, autorisation, initialisation,
 * ou démonstration en mémoire (`#/demo`). Les enfants ne sont rendus qu'une fois un stockage ouvert.
 */
export function Demarrage({ dependances, children }: DemarrageProps) {
  const { route, emplacement } = useRoute();
  const [deps] = useState(() => dependances ?? dependancesNavigateur());
  const [demo, setDemo] = useState(() => route.nom === 'demo' || modeDemoActif());
  const [chargePerformance] = useState(() => emplacement.query.charge === 'performance');
  const [etat, setEtat] = useState<Etat>({ etape: 'verification' });
  const [occupe, setOccupe] = useState(false);
  const [erreurAction, setErreurAction] = useState<string>();

  // Seule l'arrivée sur `#/demo` active la démo : « Quitter » ne doit pas être annulé avant la navigation.
  // Changement de mode : retour à l'écran de vérification (ajusté pendant le rendu, sans effet en cascade).
  const [routePrecedente, setRoutePrecedente] = useState(route.nom);
  if (route.nom !== routePrecedente) {
    setRoutePrecedente(route.nom);
    if (route.nom === 'demo' && !demo) {
      setDemo(true);
      setEtat({ etape: 'verification' });
      setErreurAction(undefined);
    }
  }

  useEffect(() => {
    let actif = true;
    if (demo) definirModeDemo(true);
    const ouverture: Promise<Etat> = demo
      ? creerAdaptateurDemo(deps.maintenant(), { chargePerformance }).then((adapter) => ({
          etape: 'demo' as const,
          contexte: { adapter, nom: 'Démonstration', mode: 'demo' as const },
        }))
      : demarrer(deps);
    ouverture.then(
      (e) => actif && setEtat(e),
      (e: unknown) => actif && setEtat({ etape: 'choisir', erreur: messageErreur(e) }),
    );
    return () => {
      actif = false;
    };
  }, [demo, deps, chargePerformance]);

  const executer = useCallback(async (action: () => Promise<EtatDemarrage | null>) => {
    setOccupe(true);
    setErreurAction(undefined);
    try {
      const suivant = await action();
      if (suivant) setEtat(suivant);
    } catch (e) {
      setErreurAction(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }, []);

  const quitterDemo = useCallback(() => {
    definirModeDemo(false);
    setDemo(false);
    setEtat({ etape: 'verification' });
    setErreurAction(undefined);
    navigate(cheminParDefaut());
  }, []);

  const changerDossier = useCallback(() => {
    setErreurAction(undefined);
    setEtat({ etape: 'choisir' });
  }, []);

  const contexte = useMemo<ContexteStockage | null>(() => {
    if (etat.etape === 'demo') return { ...etat.contexte, quitterDemo, changerDossier };
    if (etat.etape === 'pret') {
      return {
        adapter: etat.adapter,
        nom: etat.nom,
        mode: 'dossier',
        quitterDemo,
        changerDossier,
        ...(etat.session ? { session: etat.session } : {}),
      };
    }
    return null;
  }, [etat, quitterDemo, changerDossier]);

  if (contexte) return <ContexteStockageReact.Provider value={contexte}>{children}</ContexteStockageReact.Provider>;

  switch (etat.etape) {
    case 'incompatible':
      return <EcranIncompatible />;
    case 'choisir':
      return (
        <EcranChoisirDossier
          occupe={occupe}
          erreur={erreurAction ?? etat.erreur}
          onChoisir={() => void executer(() => choisirDossier(deps))}
        />
      );
    case 'autoriser':
      return (
        <EcranAutoriser
          nom={etat.nom}
          occupe={occupe}
          erreur={erreurAction ?? etat.erreur}
          onAutoriser={() => void executer(() => autoriserAcces(etat.racine))}
          onChanger={changerDossier}
        />
      );
    case 'initialiser':
      return (
        <AssistantInitialisation
          nom={etat.nom}
          occupe={occupe}
          erreur={erreurAction}
          onValider={(saisie: SaisieProjet) => void executer(() => initialiser(etat.adapter, etat.nom, saisie, deps))}
          onChanger={changerDossier}
        />
      );
    default:
      return <EcranVerification />;
  }
}
