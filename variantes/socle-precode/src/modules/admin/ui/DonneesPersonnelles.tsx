import { useEffect, useMemo, useState } from 'react';
import { messageErreur, useDepot } from '@core/app/DepotProvider';
import { CONFORMITE, champsAConfirmer } from '@core/conformite/config';
import {
  appliquerConservation,
  comptesInactifsAnciens,
  dossiersJournal,
  planConservation,
  type PlanConservation,
} from '@core/conformite/conservation';
import { exporterDonneesPersonne, nomFichierExport } from '@core/conformite/exportPersonne';
import { useSessionOptionnelle } from '@core/auth/ui/contexte';
import { recordsDe, useApp } from '@core/store';
import { Banner, Button, Card, CardTitle, Dialog, Tag, useToast } from '@core/ui';

const CHAMP = 'min-h-9 max-w-full rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';

function telecharger(nom: string, texte: string): void {
  const url = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dateFr(iso: string | null): string {
  if (!iso) return 'jamais';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short' }).format(d);
}

/**
 * Administration › Données personnelles (RGPD) : ce que l'application traite et pour combien de temps
 * (src/conformite.json), application de la durée de conservation du journal, comptes à supprimer,
 * export des données d'une personne (droit d'accès). L'effacement d'une personne = suppression de son compte
 * (onglet Utilisateurs) et de sa fiche d'annuaire ; le journal la concernant suit la durée de conservation.
 */
export function DonneesPersonnelles() {
  const depot = useDepot()?.depot ?? null;
  const toast = useToast();
  const projets = useApp((etat) => recordsDe(etat, 'projets'));
  const utilisateurs = useApp((etat) => recordsDe(etat, 'users'));
  const [plan, setPlan] = useState<PlanConservation | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [login, setLogin] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const session = useSessionOptionnelle();
  // Comme les serveurs V2 et V3 : réservé à un administrateur de tous les projets (rôle « * »).
  const adminGlobal = session?.utilisateur.actif === true && session.utilisateur.roles['*'] === 'admin';
  const { donneesPersonnelles: d, conservation, contacts } = CONFORMITE;
  const aConfirmer = champsAConfirmer(CONFORMITE);
  const dossiers = useMemo(() => dossiersJournal(projets.map((p) => p.code)), [projets]);
  const inactifs = useMemo(
    () => (depot ? comptesInactifsAnciens(utilisateurs, depot.maintenant(), conservation.comptesInactifsMois) : []),
    [depot, utilisateurs, conservation.comptesInactifsMois],
  );

  // Plan recalculé à l'ouverture et après chaque application (`tour`).
  const [tour, setTour] = useState(0);
  useEffect(() => {
    if (!depot || !adminGlobal) return;
    let actif = true;
    planConservation(depot.adapter, dossiers, depot.maintenant(), conservation.journalMois).then(
      (p) => {
        if (actif) setPlan(p);
      },
      (e: unknown) => {
        if (actif) toast.afficher({ message: messageErreur(e), ton: 'erreur', duree: 0 });
      },
    );
    return () => {
      actif = false;
    };
  }, [depot, adminGlobal, dossiers, conservation.journalMois, toast, tour]);

  const nbFichiers = plan?.fichiers.reduce((n, f) => n + f.mois.length, 0) ?? 0;

  async function appliquer() {
    if (!depot || !plan) return;
    setConfirmation(false);
    setOccupe(true);
    try {
      const r = await appliquerConservation(depot.adapter, plan);
      toast.afficher({
        message: `Journal ancien supprimé : ${r.fichiersSupprimes} fichier(s) mensuel(s)${plan.journalBase ? `, ${r.lignesBaseSupprimees} ligne(s) en base` : ''}.`,
        ton: 'succes',
      });
      setTour((n) => n + 1);
    } catch (e) {
      toast.afficher({ message: messageErreur(e), ton: 'erreur', duree: 0 });
    } finally {
      setOccupe(false);
    }
  }

  async function exporter() {
    if (!depot || !login) return;
    setOccupe(true);
    try {
      const maintenant = depot.maintenant();
      const donnees = await exporterDonneesPersonne(
        depot.adapter,
        login,
        projets.map((p) => p.code),
        maintenant,
      );
      telecharger(nomFichierExport(login, maintenant), JSON.stringify(donnees, null, 2));
      toast.afficher(
        donnees.nonLus.length
          ? { message: `Export de ${login} incomplet, faute de droits sur : ${donnees.nonLus.join(', ')}.`, ton: 'erreur', duree: 0 }
          : { message: `Données de ${login} exportées.`, ton: 'succes' },
      );
    } catch (e) {
      toast.afficher({ message: messageErreur(e), ton: 'erreur', duree: 0 });
    } finally {
      setOccupe(false);
    }
  }

  if (!adminGlobal) {
    return (
      <Card data-testid="donnees-personnelles">
        <CardTitle titre="Données personnelles" />
        <p className="m-0 text-[13px] text-muted" data-testid="rgpd-reserve">
          Réservé à un administrateur de tous les projets : l’export et la durée de conservation portent sur toute l’application.
        </p>
      </Card>
    );
  }

  if (d.personnes === 'aucune') {
    return (
      <Card data-testid="donnees-personnelles">
        <CardTitle titre="Données personnelles" />
        <p className="m-0 text-[13px] text-muted">Le cadrage indique que l’application ne traite aucune donnée personnelle.</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="donnees-personnelles">
      {aConfirmer.length > 0 && (
        <Banner ton="info" titre="Cadrage RGPD incomplet" data-testid="rgpd-a-confirmer">
          À compléter dans src/conformite.json avant la mise en service : {aConfirmer.join(', ')}.
        </Banner>
      )}
      <Card>
        <CardTitle titre="Ce que l’application traite" />
        <dl className="m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-muted">Personnes</dt>
          <dd className="m-0">{d.personnes}</dd>
          <dt className="text-muted">Finalité</dt>
          <dd className="m-0">{d.finalite}</dd>
          <dt className="text-muted">Base légale</dt>
          <dd className="m-0">{d.baseLegale}</dd>
          <dt className="text-muted">Données</dt>
          <dd className="m-0">{d.categories.join(' ; ')}</dd>
          <dt className="text-muted">Conservation</dt>
          <dd className="m-0">
            Journal {conservation.journalMois} mois ; comptes désactivés signalés après {conservation.comptesInactifsMois} mois
          </dd>
          <dt className="text-muted">Contacts</dt>
          <dd className="m-0">
            Responsable : {contacts.responsableTraitement} · DPO : {contacts.dpo}
          </dd>
        </dl>
      </Card>

      <Card>
        <CardTitle titre="Durée de conservation du journal" droite={<Tag>{conservation.journalMois} mois</Tag>} />
        {plan === null ? (
          <p className="m-0 text-[13px] text-muted">Calcul…</p>
        ) : nbFichiers === 0 && !plan.journalBase ? (
          <p className="m-0 text-[13px] text-muted" data-testid="conservation-a-jour">
            Rien à supprimer : le journal ne remonte pas avant {plan.limite}.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-[13px]" data-testid="conservation-a-appliquer">
              {nbFichiers > 0
                ? `${nbFichiers} mois de journal antérieurs à ${plan.limite} dépassent la durée de conservation${plan.journalBase ? ', ainsi que les lignes correspondantes du journal de la base' : ''}.`
                : `Journal de la base : les lignes antérieures à ${plan.limite} éventuellement restantes dépassent la durée de conservation.`}
            </p>
            <div>
              <Button variante="danger" disabled={occupe} onClick={() => setConfirmation(true)} data-testid="appliquer-conservation">
                Supprimer le journal ancien
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle titre="Comptes désactivés à examiner" droite={<Tag>{inactifs.length}</Tag>} />
        {inactifs.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun compte désactivé depuis plus de {conservation.comptesInactifsMois} mois.</p>
        ) : (
          <ul className="m-0 flex flex-col gap-1 pl-5 text-[13px]" data-testid="comptes-inactifs">
            {inactifs.map((u) => (
              <li key={u.login}>
                {u.nom} ({u.login}) · dernière connexion :{' '}
                {u.derniereConnexion ? dateFr(u.derniereConnexion) : 'jamais (date de création inconnue : vérifiez avant de supprimer)'}
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 mt-2 text-[12px] text-muted">
          Suppression depuis l’onglet Utilisateurs, avec la fiche d’annuaire si elle n’a plus d’usage.
        </p>
      </Card>

      <Card>
        <CardTitle titre="Droit d’accès : exporter les données d’une personne" />
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[13px] text-muted" htmlFor="export-login">
            Compte à exporter
          </label>
          <select id="export-login" className={CHAMP} value={login} onChange={(e) => setLogin(e.target.value)} data-testid="export-login">
            <option value="">Choisir un compte…</option>
            {utilisateurs.map((u) => (
              <option key={u.login} value={u.login}>
                {u.nom} ({u.login})
              </option>
            ))}
          </select>
          <Button disabled={occupe || !login} onClick={() => void exporter()} data-testid="exporter-personne">
            Exporter (JSON)
          </Button>
        </div>
        <p className="m-0 mt-2 text-[12px] text-muted">
          Compte (sans mot de passe), fiche d’annuaire et données des modules de chaque projet, journal la concernant, et ses actions sur
          d’autres objets sans leur contenu (qui peut concerner d’autres personnes). À transmettre à la personne qui exerce son droit
          d’accès.
        </p>
      </Card>

      <Dialog
        ouvert={confirmation}
        onFermer={() => setConfirmation(false)}
        alerte
        titre="Supprimer le journal ancien ?"
        description={plan ? `Le journal antérieur à ${plan.limite} sera supprimé définitivement.` : undefined}
        data-testid="confirmer-conservation"
        actions={
          <>
            <Button onClick={() => setConfirmation(false)}>Annuler</Button>
            <Button variante="danger" onClick={() => void appliquer()} data-testid="confirmer-suppression-journal">
              Supprimer
            </Button>
          </>
        }
      />
    </div>
  );
}
