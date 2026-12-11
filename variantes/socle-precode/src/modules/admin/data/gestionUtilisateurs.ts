import { idAleatoire } from '@core/domain/ids';
import type { Utilisateur } from '@core/domain/types';
import type { Depot } from '@core/storage/repository';
import { Instantanes } from '@core/storage/snapshots';
import { appliquerActionComptes, type ActionComptes } from '../domain/gestionUtilisateurs';

export async function preparerActionComptes(depot: Depot, projet: string, logins: readonly string[], action: ActionComptes) {
  const [users, projets] = await Promise.all([depot.load('users', { recharger: true }), depot.load('projets', { recharger: true })]);
  const apres = appliquerActionComptes(users.records, projets.records, depot.identite.user, projet, logins, action);
  return { projet, logins: [...logins], action, users, projets, apres };
}

export type PlanActionComptes = Awaited<ReturnType<typeof preparerActionComptes>>;

export async function confirmerActionComptes(depot: Depot, plan: PlanActionComptes, confirmation: string) {
  const attendu = plan.logins.length === 1 ? plan.logins[0] : 'SUPPRIMER';
  if (plan.action.type === 'supprimer' && confirmation !== attendu)
    throw new Error(`Saisissez ${attendu} pour confirmer la suppression définitive.`);
  const projets = await depot.load('projets', { recharger: true });
  if (projets.version !== plan.projets.version) throw new Error('Les projets ont changé depuis l’aperçu. Préparez à nouveau l’action.');
  const sauvegarde = await new Instantanes(depot).creer('manuel');
  await depot.mutate(
    'users',
    (fichier) => {
      if (fichier.version !== plan.users.version)
        throw new Error('Les utilisateurs ont changé depuis l’aperçu. Préparez à nouveau l’action.');
      const records = appliquerActionComptes(fichier.records, projets.records, depot.identite.user, plan.projet, plan.logins, plan.action);
      return {
        ...fichier,
        records: records.map((compte): Utilisateur => {
          const avant = fichier.records.find((c) => c.login === compte.login);
          return avant && (avant.actif !== compte.actif || JSON.stringify(avant.roles) !== JSON.stringify(compte.roles))
            ? { ...compte, versionAuthentification: idAleatoire('auth') }
            : compte;
        }),
      };
    },
    { motif: `Gestion groupée des comptes · ${plan.action.type} · ${plan.logins.join(', ')} · sauvegarde projet ${sauvegarde.nom}` },
  );
  // Le dépôt crée aussi une copie de users.json dans _admin/_backups avant l'écriture.
}
