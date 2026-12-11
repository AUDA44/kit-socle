import { Page } from '@core/app/Page';
import { lien } from '@core/app/router';
import { peut } from '@core/auth/permissions';
import { useSessionOptionnelle } from '@core/auth/ui/contexte';
import { SOURCE_DISTANTE } from '@core/app/demarrage/acces';
import { motProjet } from '@core/domain/parametres';
import { cx } from '@core/ui';
import { ongletsVisibles, type OngletAdmin } from '../domain/onglets';
import { Donnees } from './Donnees';
import { DonneesPersonnelles } from './DonneesPersonnelles';
import { Projets } from './Projets';
import { Utilisateurs } from './Utilisateurs';
import { AnnuaireRattachements } from './AnnuaireRattachements';
import { Apparence } from './Apparence';

const LIBELLES: Record<OngletAdmin, string> = {
  utilisateurs: 'Utilisateurs',
  annuaire: 'Annuaire et rattachements',
  projets: motProjet({ pluriel: true, majuscule: true }),
  donnees: 'Données',
  rgpd: 'Données personnelles',
  apparence: 'Apparence',
};

export function AdminPage({ onglet }: { onglet: OngletAdmin }) {
  const session = useSessionOptionnelle();
  const adminGlobal = session?.utilisateur.actif === true && session.utilisateur.roles['*'] === 'admin';
  // « Données personnelles » porte sur toute l'application : réservé à un administrateur de tous les projets.
  // V2 et V3 : le service n'accepte les comptes et la liste des projets que d'un administrateur de tous les projets.
  // L'annuaire rattache des personnes aux comptes : il écrit aussi le fichier des comptes.
  // L'apparence vaut pour toute l'application (`_admin/parametres.json`) : même règle.
  const reserveAdminGlobal = (o: OngletAdmin) =>
    o === 'rgpd' || o === 'apparence' || (SOURCE_DISTANTE !== null && (o === 'utilisateurs' || o === 'projets' || o === 'annuaire'));
  const visibles = ongletsVisibles((droit) => (session ? peut(session.utilisateur, session.projet.code, droit) : false)).filter(
    (o) => !reserveAdminGlobal(o) || adminGlobal,
  );
  // Rubrique demandée non accessible (lien du menu vers « Utilisateurs ») : première rubrique accessible.
  const courant = visibles.includes(onglet) ? onglet : visibles[0];
  const affiche = (o: OngletAdmin) => courant === o;
  return (
    <Page titre="Administration" data-testid="page-admin">
      <nav aria-label="Rubriques d’administration" className="flex flex-wrap gap-1 border-b border-line">
        {visibles.map((o) => {
          const actif = o === courant;
          return (
            <a
              key={o}
              href={lien({ nom: 'admin', onglet: o })}
              aria-current={actif ? 'page' : undefined}
              data-testid={`onglet-admin-${o}`}
              className={cx(
                '-mb-px inline-flex min-h-10 items-center border-b-2 px-3 text-[14px] no-underline transition-colors',
                actif ? 'border-accent font-medium text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              {LIBELLES[o]}
            </a>
          );
        })}
      </nav>
      {courant === undefined && (
        <p className="m-0 text-[14px] text-muted" data-testid="onglet-admin-reserve">
          Rubrique réservée à un administrateur de tous les {motProjet({ pluriel: true })}.
        </p>
      )}
      {affiche('utilisateurs') && <Utilisateurs />}
      {affiche('annuaire') && <AnnuaireRattachements />}
      {affiche('projets') && <Projets />}
      {affiche('rgpd') && <DonneesPersonnelles />}
      {affiche('apparence') && <Apparence />}
      {affiche('donnees') && (
        <div className="flex flex-col gap-4">
          <Donnees />
        </div>
      )}
    </Page>
  );
}
