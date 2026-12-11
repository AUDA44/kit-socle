import { useState } from 'react';
import { useDepot, messageErreur } from '@core/app/DepotProvider';
import { useSession } from '@core/auth/ui/contexte';
import { LIBELLES_ROLES, ROLE_PAR_DEFAUT, ROLES } from '@core/auth/domain/comptes';
import type { Role, Utilisateur } from '@core/domain/types';
import { Banner, Button, Dialog, useToast } from '@core/ui';
import { preparerActionComptes, confirmerActionComptes, type PlanActionComptes } from '../data/gestionUtilisateurs';
import { projetsDuCompte, type ActionComptes } from '../domain/gestionUtilisateurs';

export function ActionsComptes({
  logins,
  onTermine,
  suppressionSeule = false,
}: {
  logins: readonly string[];
  onTermine: () => void;
  suppressionSeule?: boolean;
}) {
  const depot = useDepot()?.depot;
  const session = useSession();
  const toast = useToast();
  const [type, setType] = useState<ActionComptes['type']>('role');
  const [role, setRole] = useState<Role>(ROLE_PAR_DEFAUT);
  const [plan, setPlan] = useState<PlanActionComptes | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function preparer(supprimer = false) {
    if (!depot) return;
    setEnCours(true);
    setErreur(null);
    setConfirmation('');
    try {
      const action: ActionComptes = supprimer ? { type: 'supprimer' } : type === 'role' ? { type, role } : { type };
      setPlan(await preparerActionComptes(depot, session.projet.code, logins, action));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }
  async function confirmer() {
    if (!depot || !plan) return;
    setEnCours(true);
    setErreur(null);
    try {
      await confirmerActionComptes(depot, plan, confirmation);
      setPlan(null);
      toast.afficher({ ton: 'succes', message: `${plan.logins.length} compte(s) : action ${plan.action.type} enregistrée.` });
      onTermine();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }
  function roles(compte: Utilisateur) {
    return (
      [
        compte.roles['*'] ? `Tous les projets : ${LIBELLES_ROLES[compte.roles['*']]}` : '',
        ...projetsDuCompte(compte, plan?.projets.records ?? []).map(
          (code) => `${code} : ${LIBELLES_ROLES[compte.roles[code] ?? compte.roles['*'] ?? ROLE_PAR_DEFAUT]}`,
        ),
      ]
        .filter(Boolean)
        .join(' · ') || 'Sans accès'
    );
  }
  return (
    <>
      {!suppressionSeule && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-accent bg-accent-soft p-3" data-testid="actions-comptes">
          <strong className="self-center text-[13px]">{logins.length} utilisateur(s) sélectionné(s)</strong>
          <label className="flex flex-col gap-1 text-[12px]">
            Action
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ActionComptes['type'])}
              className="min-h-10 rounded-lg border border-line-strong bg-surface px-3"
              data-testid="action-comptes"
            >
              <option value="role">Affecter un rôle au projet courant</option>
              <option value="activer">Activer les comptes (tous projets)</option>
              <option value="desactiver">Désactiver les comptes (tous projets)</option>
              <option value="retirer">Retirer l’accès au projet courant</option>
              <option value="supprimer">Supprimer définitivement (tous projets)</option>
            </select>
          </label>
          {type === 'role' && (
            <label className="flex flex-col gap-1 text-[12px]">
              Rôle
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="min-h-10 rounded-lg border border-line-strong bg-surface px-3"
                data-testid="role-comptes"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {LIBELLES_ROLES[r]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button disabled={enCours || !depot || !logins.length} onClick={() => void preparer()} data-testid="preparer-action-comptes">
            Voir les impacts
          </Button>
        </div>
      )}
      {suppressionSeule && (
        <Button variante="danger" disabled={enCours || !depot} onClick={() => void preparer(true)} data-testid="supprimer-utilisateur">
          Supprimer définitivement…
        </Button>
      )}
      {!plan && erreur && (
        <Banner ton="danger" titre="Action refusée">
          {erreur}
        </Banner>
      )}
      <Dialog
        ouvert={!!plan}
        onFermer={() => {
          if (!enCours) {
            setPlan(null);
            setErreur(null);
          }
        }}
        titre="Confirmer les changements des comptes"
        largeur={760}
        description="Vérifiez tous les projets concernés. Aucune modification n’est faite avant confirmation."
        data-testid="confirmation-comptes"
        actions={
          <>
            <Button disabled={enCours} onClick={() => setPlan(null)}>
              Annuler
            </Button>
            <Button
              variante={plan?.action.type === 'supprimer' ? 'danger' : 'primaire'}
              disabled={
                enCours || (plan?.action.type === 'supprimer' && confirmation !== (plan.logins.length === 1 ? plan.logins[0] : 'SUPPRIMER'))
              }
              onClick={() => void confirmer()}
              data-testid="confirmer-action-comptes"
            >
              {enCours ? 'Enregistrement…' : 'Confirmer'}
            </Button>
          </>
        }
      >
        {plan && (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-[13px]">
              Action :{' '}
              <strong>
                {plan.action.type === 'role' ? `Rôle ${LIBELLES_ROLES[plan.action.role]} sur ${plan.projet}` : plan.action.type}
              </strong>
              . Le lot est refusé en entier si un compte est protégé ou modifié depuis l’aperçu.
            </p>
            {plan.logins.map((login) => {
              const avant = plan.users.records.find((c) => c.login === login)!;
              const apres = plan.apres.find((c) => c.login === login);
              const multi = !!avant.roles['*'] || projetsDuCompte(avant, plan.projets.records).length > 1;
              return (
                <div key={login} className="rounded-lg border border-line p-3 text-[13px]">
                  <strong>
                    {avant.nom} · {login}
                  </strong>
                  {multi && (
                    <p className="my-1 font-semibold text-warning">
                      Attention : compte multiprojets{avant.roles['*'] ? ' avec accès global' : ''}.
                    </p>
                  )}
                  <p className="my-1">
                    Avant : {roles(avant)} · {avant.actif ? 'Actif' : 'Désactivé'}
                  </p>
                  <p className="my-1">
                    Après :{' '}
                    {apres
                      ? `${roles(apres)} · ${apres.actif ? 'Actif' : 'Désactivé'}`
                      : 'Compte supprimé de tous les projets, connexion impossible.'}
                  </p>
                </div>
              );
            })}
            <p className="m-0 text-[12px] text-muted">
              Les contributions et personnes de l’annuaire ne sont pas supprimées. Les identifiants supprimés ne sont pas réutilisables. Une
              copie de sécurité des comptes est créée dans _admin/_backups avant écriture ; elle est distincte de l’instantané du projet.
            </p>
            {plan.action.type === 'retirer' && (
              <p className="m-0 text-[12px] text-muted">
                Un accès global est converti en droits explicites sur les autres projets existants ; les futurs projets ne seront plus
                accessibles automatiquement.
              </p>
            )}
            {plan.action.type === 'supprimer' && (
              <label className="flex flex-col gap-1 text-[13px]">
                Saisissez {plan.logins.length === 1 ? plan.logins[0] : 'SUPPRIMER'} pour supprimer définitivement
                <input
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  autoComplete="off"
                  className="min-h-10 rounded-lg border border-line-strong bg-surface px-3"
                  data-testid="confirmation-suppression-compte"
                />
              </label>
            )}
            {erreur && (
              <Banner ton="danger" titre="Action non enregistrée">
                {erreur}
              </Banner>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
