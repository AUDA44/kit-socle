import { useId, useState } from 'react';
import type { NomCollection } from '@core/domain/types';
import { useSession } from '@core/auth/ui/contexte';
import { messageErreur, useDepot } from '@core/app/DepotProvider';
import { Banner, Button, Card, CardTitle, useToast } from '@core/ui';
import { collectionsProjetAdmin, controlerPurge, preparerPurge, purgerProjet, type PlanPurge } from '../data/operations';

const CHAMP = 'min-h-9 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';

/** Remise à zéro du projet avant un nouvel import, réservée à l’administrateur. */
export function PurgeProjet({ onTermine }: { onTermine: () => Promise<void> | void }) {
  const depot = useDepot()?.depot ?? null;
  const session = useSession();
  const toast = useToast();
  const idBase = useId();
  const collections = collectionsProjetAdmin().filter((c) => c.nom !== 'personnes');
  const [ouvert, setOuvert] = useState(false);
  const [choix, setChoix] = useState<Set<NomCollection>>(() => new Set(collections.map((c) => c.nom)));
  const [oublierModeles, setOublierModeles] = useState(true);
  const [codeSaisi, setCodeSaisi] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [supprimerUtilisateurs, setSupprimerUtilisateurs] = useState(false);
  const [supprimerAnnuaire, setSupprimerAnnuaire] = useState(false);
  const [plan, setPlan] = useState<PlanPurge | null>(null);
  const admin = session.role === 'admin';
  const codeProjet = session.projet.code;

  function basculer(nom: NomCollection) {
    setPlan(null);
    setChoix((actuel) => {
      const suivant = new Set(actuel);
      if (suivant.has(nom)) suivant.delete(nom);
      else suivant.add(nom);
      return suivant;
    });
  }

  function fermer() {
    setOuvert(false);
    setCodeSaisi('');
    setMotDePasse('');
    setErreur(null);
    setPlan(null);
    setSupprimerUtilisateurs(false);
    setSupprimerAnnuaire(false);
  }

  async function purger() {
    if (!depot) return;
    setEnCours(true);
    setErreur(null);
    try {
      const refus = await controlerPurge(
        { codeSaisi, motDePasse },
        { codeProjet, empreinte: session.utilisateur, ...(session.verifierMotDePasse ? { verifier: session.verifierMotDePasse } : {}) },
      );
      if (refus) {
        setErreur(refus);
        return;
      }
      const demande = { collections: [...choix], oublierModelesImport: oublierModeles, supprimerUtilisateurs, supprimerAnnuaire };
      if (!plan) {
        setPlan(await preparerPurge(depot, demande));
        return;
      }
      const resultat = await purgerProjet(depot, demande, plan);
      fermer();
      await onTermine();
      toast.afficher({
        message: `Projet vidé (${resultat.collections.length} fichier(s)). Sauvegarde de sécurité : ${resultat.avantPurge}.`,
        ton: 'succes',
      });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3" data-testid="purge-projet">
      <CardTitle
        titre="Vider le projet"
        droite={
          !ouvert && (
            <Button variante="danger" taille="sm" onClick={() => setOuvert(true)} disabled={!admin || !depot} data-testid="ouvrir-purge">
              Vider le projet…
            </Button>
          )
        }
      />
      <p className="m-0 text-[13px] text-muted">
        Remet le projet {codeProjet} à zéro, par exemple pour recommencer un import incomplet. Une sauvegarde « Avant purge » est créée
        d’abord. Les comptes et l’annuaire sont conservés par défaut ; leur suppression est optionnelle. Les administrateurs, les
        référentiels et les sauvegardes sont protégés.
      </p>
      {!admin && <p className="m-0 text-[13px] text-muted">Réservé à l’administrateur.</p>}
      {ouvert && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void purger();
          }}
        >
          <fieldset disabled={enCours} className="m-0 flex flex-wrap gap-x-4 gap-y-2 border-0 p-0">
            <legend className="mb-1 text-[13px] font-medium text-ink">Fichiers à vider</legend>
            {collections.map((c) => (
              <label key={c.nom} className="inline-flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={choix.has(c.nom)} onChange={() => basculer(c.nom)} data-testid={`purge-${c.nom}`} />
                <span className="font-mono">{c.fichier}</span>
              </label>
            ))}
            <label className="inline-flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={oublierModeles}
                onChange={(e) => {
                  setOublierModeles(e.target.checked);
                  setPlan(null);
                }}
                data-testid="purge-modeles"
              />
              Oublier les modèles d’import mémorisés
            </label>
          </fieldset>
          <fieldset disabled={enCours} className="m-0 flex flex-col gap-2 rounded-xl border border-warning p-3">
            <legend className="px-1 text-[13px] font-semibold">Options supplémentaires · non sélectionnées par défaut</legend>
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={supprimerUtilisateurs}
                onChange={(e) => {
                  setSupprimerUtilisateurs(e.target.checked);
                  setPlan(null);
                }}
                data-testid="purge-utilisateurs"
              />
              Supprimer les comptes exclusifs non administrateurs et retirer les accès au projet des comptes multiprojets
            </label>
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={supprimerAnnuaire}
                onChange={(e) => {
                  setSupprimerAnnuaire(e.target.checked);
                  setPlan(null);
                }}
                data-testid="purge-annuaire"
              />
              Supprimer les personnes non protégées de l’annuaire
            </label>
            <p className="m-0 text-[12px] text-muted">
              Les administrateurs de tout projet restent conservés. Les personnes liées aux comptes conservés ou encore référencées par les
              données non purgées sont protégées. Aucun autre projet n’est vidé.
            </p>
          </fieldset>
          {plan && (
            <div className="rounded-xl border border-warning p-3 text-[13px]" data-testid="apercu-purge">
              <strong>Vérifiez les impacts avant de confirmer</strong>
              <p>
                {choix.size} fichier(s) métier à vider · {plan.supprimes.length} compte(s) supprimé(s) · {plan.retires.length} accès projet
                retiré(s) · {plan.personnes.length} personne(s) supprimée(s) · {plan.annuaire.records.length - plan.personnes.length}{' '}
                personne(s) conservée(s).
              </p>
              {plan.supprimes.length > 0 && <p>Comptes supprimés : {plan.supprimes.join(', ')}.</p>}
              {plan.retires.length > 0 && (
                <p>
                  Attention, comptes multiprojets conservés, accès à {codeProjet} retiré : {plan.retires.join(', ')}. Leurs autres projets
                  existants restent accessibles ; les accès globaux deviennent explicites.
                </p>
              )}
              <p>
                Les comptes sont sauvegardés séparément dans _admin/_backups avant écriture. L’instantané du projet ne restaure pas les
                comptes globaux. Une purge multi-fichiers n’est pas une transaction : en cas d’échec partiel, consultez ces sauvegardes.
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px]" htmlFor={`${idBase}-code`}>
              Code du projet ({codeProjet})
              <input
                id={`${idBase}-code`}
                className={CHAMP}
                value={codeSaisi}
                onChange={(e) => setCodeSaisi(e.target.value)}
                autoComplete="off"
                data-testid="purge-code"
              />
            </label>
            <label className="flex flex-col gap-1 text-[13px]" htmlFor={`${idBase}-mdp`}>
              Votre mot de passe
              <input
                id={`${idBase}-mdp`}
                type="password"
                className={CHAMP}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                autoComplete="current-password"
                data-testid="purge-mot-de-passe"
              />
            </label>
            <Button type="submit" variante="danger" disabled={enCours || !depot} data-testid="confirmer-purge">
              {enCours ? 'Traitement…' : plan ? 'Confirmer la purge définitive' : 'Vérifier les impacts'}
            </Button>
            <Button type="button" variante="fantome" onClick={fermer} disabled={enCours}>
              Annuler
            </Button>
          </div>
          {erreur && (
            <Banner ton="danger" titre="Purge refusée">
              {erreur}
            </Banner>
          )}
        </form>
      )}
    </Card>
  );
}
