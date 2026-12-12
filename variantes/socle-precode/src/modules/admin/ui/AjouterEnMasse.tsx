import ExcelJS from 'exceljs';
import { useEffect, useMemo, useState } from 'react';
import { useDepot, messageErreur } from '@core/app/DepotProvider';
import { lireClasseur, texteCellule } from '@core/excel/lireClasseur';
import { normaliser } from '@core/domain/normaliser';
import type { Projet, Role } from '@core/domain/types';
import type { Personne } from '@core/annuaire/domain/types';
import { useSession } from '@core/auth/ui/contexte';
import { hacherMotDePasse } from '@core/auth/crypto';
import { LIBELLES_ROLES, ROLES } from '@core/auth/domain/comptes';
import { Banner, Button, Card, CardTitle, Dialog, useToast } from '@core/ui';
import { recordsDe, useApp } from '@core/store';
import { proposerComptesPersonne } from '../domain/rattachements';
import { profilPourProjet } from '../domain/profils';
import {
  CHAMPS_IMPORT_UTILISATEURS,
  ENTETES_MODELE_UTILISATEURS,
  champsObligatoiresManquants,
  convertirTableauUtilisateurs,
  parserTableauUtilisateurs,
  planifierImportUtilisateurs,
  proposerCorrespondancesUtilisateurs,
  type ChampImportUtilisateur,
  type CorrespondanceImportUtilisateur,
  type LigneImportUtilisateur,
  type TableauImportUtilisateur,
} from '../domain/importMasse';
import {
  appliquerImportUtilisateursEnMasse,
  ApercuImportPerimeError,
  ImportUtilisateursPartielError,
  chargerContexteImportUtilisateurs,
  type ContexteChargeImportUtilisateurs,
  type ResultatImportUtilisateurs,
} from '../data/importMasse';

const CLASSE_CHAMP = 'min-h-10 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';
const LIBELLES_CHAMPS: Record<ChampImportUtilisateur, string> = {
  identifiant: 'Identifiant',
  prenom: 'Prénom',
  nom: 'Nom',
  nomAffichage: 'Nom d’affichage',
  email: 'E-mail',
  projet: 'Projet',
  role: 'Rôle',
};
const CLE_AUCUN_RATTACHEMENT = '__aucun__';
const CLE_NOUVELLE_PERSONNE = '__nouvelle__';

type ModeSource = 'fichier' | 'coller' | 'annuaire';

function telecharger(nom: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function celluleCsv(valeur: string): string {
  return `"${valeur.replace(/"/g, '""')}"`;
}

function nomComplet(personne: Personne): string {
  return `${personne.prenom} ${personne.nom}`.trim();
}

function cleLigne(ligne: LigneImportUtilisateur): string {
  return `${ligne.numero}:${ligne.projet}`;
}

function identifiantDepuisPersonne(personne: Personne, dejaPris: Set<string>): string {
  const base =
    normaliser(`${personne.prenom}.${personne.nom}`)
      .replace(/[^a-z0-9._-]+/g, '.')
      .replace(/^[._-]+|[._-]+$/g, '') || 'utilisateur';
  let candidat = base;
  let suffixe = 2;
  while (dejaPris.has(candidat)) {
    candidat = `${base}.${suffixe}`;
    suffixe += 1;
  }
  dejaPris.add(candidat);
  return candidat;
}

function lireTableauExcel(classeur: ExcelJS.Workbook): TableauImportUtilisateur {
  const feuille = classeur.worksheets.find((item) => item.rowCount > 0);
  if (!feuille) throw new Error('Le classeur ne contient aucune feuille avec des données.');
  const derniereColonne = feuille.columnCount;
  const entetes = Array.from({ length: derniereColonne }, (_, index) => texteCellule(feuille.getRow(1).getCell(index + 1)));
  const lignes: TableauImportUtilisateur['lignes'] = [];
  for (let numero = 2; numero <= feuille.rowCount; numero += 1) {
    const cellules = Array.from({ length: derniereColonne }, (_, index) => texteCellule(feuille.getRow(numero).getCell(index + 1)));
    if (cellules.some((valeur) => valeur.trim() !== '')) lignes.push({ numero, cellules });
  }
  if (lignes.length === 0) throw new Error('Le classeur doit contenir au moins une ligne de personne.');
  return { entetes, lignes, separateur: ';' };
}

function creerModeleCsv(): string {
  return `\uFEFF${ENTETES_MODELE_UTILISATEURS.map(celluleCsv).join(';')}\r\n`;
}

export function AjouterEnMasse({
  onFermer,
  personnesSelectionnees = [],
  onOccupation,
}: {
  onFermer: () => void;
  personnesSelectionnees?: readonly string[];
  onOccupation?: (occupe: boolean) => void;
}) {
  const depotEtat = useDepot();
  const depot = depotEtat?.depot ?? null;
  const session = useSession();
  const toast = useToast();
  const utilisateurs = useApp((etat) => recordsDe(etat, 'users'));
  const projets = useApp((etat) => recordsDe(etat, 'projets'));
  const personnes = useApp((etat) => recordsDe(etat, 'personnes'));
  const [source, setSource] = useState<ModeSource>(personnesSelectionnees.length > 0 ? 'annuaire' : 'fichier');
  const [tableauColle, setTableauColle] = useState('');
  const [tableau, setTableau] = useState<TableauImportUtilisateur | null>(null);
  const [correspondances, setCorrespondances] = useState<CorrespondanceImportUtilisateur | null>(null);
  const [lignesDirectes, setLignesDirectes] = useState<LigneImportUtilisateur[] | null>(null);
  const [selectionAnnuaire, setSelectionAnnuaire] = useState<Set<string>>(new Set(personnesSelectionnees));
  const [comptesChoisis, setComptesChoisis] = useState<Record<string, string>>({});
  const [roleNouveauxAcces, setRoleNouveauxAcces] = useState<Role>('lecteur');
  const [rolesChoisis, setRolesChoisis] = useState<Record<string, Role>>({});
  const [contexteCharge, setContexteCharge] = useState<ContexteChargeImportUtilisateurs | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [mode, setMode] = useState<'ajouter' | 'mettre-a-jour'>('ajouter');
  const [misesAJourSelectionnees, setMisesAJourSelectionnees] = useState<Set<string>>(new Set());
  const [confirmerRolesAdmin, setConfirmerRolesAdmin] = useState(false);
  const [creerPersonnesManquantes, setCreerPersonnesManquantes] = useState(false);
  const [arbitragesIdentite, setArbitragesIdentite] = useState<Record<string, string>>({});
  const [confirmationOuverte, setConfirmationOuverte] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [resultat, setResultat] = useState<ResultatImportUtilisateurs | null>(null);

  useEffect(() => {
    onOccupation?.(enCours);
  }, [enCours, onOccupation]);

  useEffect(() => {
    let annule = false;
    // Chargement asynchrone du contexte d'import : les indicateurs font partie de la tâche lancée.
    void (async () => {
      if (!depot) {
        setErreur('Le dépôt de données n’est pas encore disponible.');
        setChargement(false);
        return;
      }
      setChargement(true);
      try {
        const contexte = await chargerContexteImportUtilisateurs(depot, projets as readonly Projet[]);
        if (!annule) {
          setContexteCharge(contexte);
          setErreur(null);
        }
      } catch (cause: unknown) {
        if (!annule) setErreur(messageErreur(cause));
      } finally {
        if (!annule) setChargement(false);
      }
    })();
    return () => {
      annule = true;
    };
  }, [depot, projets]);

  const lignes = useMemo(() => {
    const source =
      lignesDirectes ??
      (tableau && correspondances && champsObligatoiresManquants(correspondances).length === 0
        ? convertirTableauUtilisateurs(tableau, correspondances)
        : []);
    return source.map((ligne) => {
      const role = rolesChoisis[cleLigne(ligne)];
      return role ? { ...ligne, role, roleBrut: LIBELLES_ROLES[role] } : ligne;
    });
  }, [lignesDirectes, tableau, correspondances, rolesChoisis]);

  const plan = useMemo(() => {
    if (!contexteCharge) return null;
    return planifierImportUtilisateurs(lignes, contexteCharge.contexte, {
      mode,
      misesAJourSelectionnees,
      confirmerRolesAdmin,
      creerPersonnesManquantes,
      arbitragesIdentite,
    });
  }, [lignes, contexteCharge, mode, misesAJourSelectionnees, confirmerRolesAdmin, creerPersonnesManquantes, arbitragesIdentite]);

  const personnesAnnuaire = personnes as readonly Personne[];
  const comptesDejaLies = useMemo(
    () =>
      new Set(
        utilisateurs.flatMap((utilisateur) => {
          const personneId = profilPourProjet(utilisateur, session.projet.code, personnesAnnuaire).personneId;
          return personneId ? [personneId] : [];
        }),
      ),
    [utilisateurs, session.projet.code, personnesAnnuaire],
  );
  const personnesDisponibles = personnesAnnuaire.filter((personne) => !comptesDejaLies.has(personne.id));
  const nombreSelectionne = personnesDisponibles.filter((personne) => selectionAnnuaire.has(personne.id)).length;
  const choixCompte = (personne: Personne) => {
    const proposition = proposerComptesPersonne(personne, session.projet.code, utilisateurs, personnesAnnuaire);
    return comptesChoisis[personne.id] ?? proposition.compte?.login ?? (proposition.candidats.length ? '' : '__nouveau__');
  };
  const choixManquants = personnesDisponibles.some((p) => selectionAnnuaire.has(p.id) && !choixCompte(p));
  const roleAdminDansTableau = lignes.some((ligne) => ligne.role === 'admin');
  const champsManquants = correspondances ? champsObligatoiresManquants(correspondances) : [];
  const lignesAConfirmer =
    plan?.lignes.filter(
      (ligne) => ligne.statut === 'creation' || (ligne.statut === 'mise-a-jour' && (ligne.changements.length > 0 || ligne.creerPersonne)),
    ) ?? [];

  function appliquerTableau(nouveauTableau: TableauImportUtilisateur) {
    setTableau(nouveauTableau);
    setCorrespondances(proposerCorrespondancesUtilisateurs(nouveauTableau.entetes));
    setLignesDirectes(null);
    setResultat(null);
    setErreur(null);
    setArbitragesIdentite({});
    setMisesAJourSelectionnees(new Set());
    setRolesChoisis({});
    setConfirmerRolesAdmin(false);
  }

  async function lireFichier(fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    setResultat(null);
    setEnCours(true);
    try {
      const nom = fichier.name.toLocaleLowerCase('fr-FR');
      if (nom.endsWith('.csv') || nom.endsWith('.txt')) {
        appliquerTableau(parserTableauUtilisateurs(await fichier.text()));
      } else if (nom.endsWith('.xlsx')) {
        const classeur = await lireClasseur(await fichier.arrayBuffer());
        appliquerTableau(lireTableauExcel(classeur));
      } else {
        throw new Error('Choisissez un fichier .xlsx ou .csv UTF-8.');
      }
    } catch (cause) {
      setErreur(messageErreur(cause));
    } finally {
      setEnCours(false);
    }
  }

  function analyserCollage() {
    try {
      appliquerTableau(parserTableauUtilisateurs(tableauColle));
      setSource('coller');
    } catch (cause) {
      setErreur(messageErreur(cause));
    }
  }

  function ajouterPersonnesSelectionnees() {
    const choisies = personnesDisponibles.filter((personne) => selectionAnnuaire.has(personne.id));
    const loginsPris = new Set([
      ...utilisateurs.map((utilisateur) => utilisateur.login),
      ...(contexteCharge?.contexte.identifiantsSupprimes ?? []),
    ]);
    const arbitrages: Record<string, string> = {};
    const existants = new Set<string>();
    const nouvelles = choisies.map((personne, index) => {
      const compte = utilisateurs.find((c) => c.login === choixCompte(personne));
      const identifiant = compte?.login ?? identifiantDepuisPersonne(personne, loginsPris);
      if (compte) existants.add(compte.login);
      arbitrages[`${index + 2}:${session.projet.code}`] = personne.id;
      const role = compte?.roles[session.projet.code] ?? compte?.roles['*'] ?? roleNouveauxAcces;
      return {
        numero: index + 2,
        identifiant,
        prenom: personne.prenom,
        nom: personne.nom,
        nomAffichage: '',
        email: personne.email ?? '',
        projet: session.projet.code,
        roleBrut: LIBELLES_ROLES[role],
        role,
      };
    });
    setLignesDirectes(nouvelles);
    setTableau(null);
    setCorrespondances(null);
    setResultat(null);
    setErreur(null);
    setArbitragesIdentite(arbitrages);
    setMode(existants.size ? 'mettre-a-jour' : 'ajouter');
    setMisesAJourSelectionnees(existants);
    setSelectionAnnuaire(new Set());
    setRolesChoisis({});
    setConfirmerRolesAdmin(false);
  }

  function modifierCorrespondance(champ: ChampImportUtilisateur, index: string) {
    setCorrespondances((actuel) => (actuel ? { ...actuel, [champ]: index ? Number(index) : null } : actuel));
  }

  function modifierArbitrage(cle: string, valeur: string) {
    setArbitragesIdentite((actuel) => {
      const prochain = { ...actuel };
      if (valeur) prochain[cle] = valeur;
      else delete prochain[cle];
      return prochain;
    });
  }

  async function confirmerImport() {
    if (!depot || !plan || !contexteCharge) return;
    setConfirmationOuverte(false);
    setEnCours(true);
    setErreur(null);
    try {
      const applique = await appliquerImportUtilisateursEnMasse(depot, projets as readonly Projet[], contexteCharge, plan, {
        hacher: hacherMotDePasse,
      });
      setResultat(applique);
      toast.afficher({
        ton: applique.avertissement ? 'info' : 'succes',
        message: `${applique.comptesCrees} compte(s) créé(s), ${applique.comptesMisAJour} mis à jour.`,
        duree: applique.avertissement ? 0 : undefined,
      });
    } catch (cause) {
      const message = messageErreur(cause);
      setErreur(message);
      toast.afficher({ ton: 'erreur', message, duree: 0 });
      if (cause instanceof ApercuImportPerimeError || cause instanceof ImportUtilisateursPartielError) {
        try {
          const contexte = await chargerContexteImportUtilisateurs(depot, projets as readonly Projet[]);
          setContexteCharge(contexte);
        } catch (actualisation) {
          setErreur(`${message} Actualisation impossible : ${messageErreur(actualisation)}`);
        }
      }
    } finally {
      setEnCours(false);
    }
  }

  async function telechargerModeleExcel() {
    const classeur = new ExcelJS.Workbook();
    const feuille = classeur.addWorksheet('Utilisateurs');
    feuille.addRow(ENTETES_MODELE_UTILISATEURS);
    feuille.views = [{ state: 'frozen', ySplit: 1 }];
    feuille.getRow(1).font = { bold: true };
    feuille.columns = ENTETES_MODELE_UTILISATEURS.map((header) => ({ width: Math.max(16, header.length + 4) }));
    const contenu = await classeur.xlsx.writeBuffer();
    telecharger(
      'modele_utilisateurs.xlsx',
      new Blob([contenu], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
  }

  function telechargerBordereau() {
    if (!resultat || resultat.secretsTemporaires.length === 0) return;
    const lignesCsv = [
      ['Identifiant', 'Mot de passe temporaire'],
      ...resultat.secretsTemporaires.map((secret) => [secret.login, secret.motDePasse]),
    ];
    const contenu = `\uFEFF${lignesCsv.map((ligne) => ligne.map(celluleCsv).join(';')).join('\r\n')}\r\n`;
    telecharger('bordereau-remise-comptes.csv', new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
    setResultat({ ...resultat, secretsTemporaires: [] });
  }

  function basculerCompte(login: string, selectionne: boolean) {
    setMisesAJourSelectionnees((actuel) => {
      const prochain = new Set(actuel);
      if (selectionne) prochain.add(login);
      else prochain.delete(login);
      return prochain;
    });
  }

  return (
    <Card className="flex flex-col gap-4" data-testid="import-utilisateurs-masse">
      <CardTitle
        titre="Ajouter des utilisateurs en masse"
        droite={
          <Button taille="sm" onClick={onFermer} disabled={enCours}>
            Fermer
          </Button>
        }
      />
      <p className="m-0 text-[13px] text-muted">
        Un compte n’est jamais créé par le seul import de l’annuaire. Vérifiez le projet et les droits avant confirmation. Les nouveaux
        comptes reçoivent chacun un mot de passe temporaire unique, à changer à la première connexion.
      </p>
      {erreur && (
        <Banner ton="danger" titre="L’import n’a pas été entièrement appliqué">
          {erreur}
        </Banner>
      )}
      {chargement && (
        <p role="status" className="m-0 text-[13px] text-muted">
          Chargement des comptes, annuaires et référentiels…
        </p>
      )}

      {resultat && (
        <section
          className="flex flex-col gap-3 rounded-xl border border-line-soft p-4"
          aria-label="Bilan de l’import"
          data-testid="bilan-import-utilisateurs"
        >
          <h3 className="m-0 text-[15px] font-semibold">Bilan de l’import</h3>
          <p className="m-0 text-[13px]">
            {resultat.comptesCrees} compte(s) créé(s), {resultat.comptesExistants} existant(s) laissés inchangés, {resultat.comptesMisAJour}{' '}
            mis à jour, {resultat.personnesLiees} rattachement(s) et {resultat.personnesCreees} personne(s) créée(s) dans l’annuaire ;{' '}
            {resultat.lignesRejetees} ligne(s) rejetée(s).
          </p>
          {resultat.droitsProposes > 0 && (
            <p className="m-0 text-[13px] text-warning">
              {resultat.droitsProposes} attribution(s) de rôle non-Lecteur ont été appliquées après confirmation.
            </p>
          )}
          {resultat.avertissement && (
            <Banner ton="info" titre="Écriture partiellement signalée">
              {resultat.avertissement}
            </Banner>
          )}
          {resultat.secretsTemporaires.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-[12px] text-warning">
                Le bordereau contient des secrets temporaires en clair. Transmettez chaque ligne à la personne concernée, ne partagez pas le
                fichier collectivement et supprimez-le après remise.
              </p>
              <Button variante="primaire" onClick={telechargerBordereau} data-testid="telecharger-bordereau-utilisateurs">
                Télécharger le bordereau de remise une fois
              </Button>
            </div>
          ) : (
            <p className="m-0 text-[12px] text-muted">Aucun mot de passe temporaire n’est conservé dans le compte rendu.</p>
          )}
        </section>
      )}

      {!chargement && contexteCharge && !resultat && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Source des utilisateurs">
            {(
              [
                ['fichier', 'Fichier XLSX / CSV'],
                ['coller', 'Coller un tableau'],
                ['annuaire', 'Sélectionner dans l’annuaire'],
              ] as const
            ).map(([valeur, libelle]) => (
              <Button key={valeur} taille="sm" variante={source === valeur ? 'primaire' : 'secondaire'} onClick={() => setSource(valeur)}>
                {libelle}
              </Button>
            ))}
          </div>

          {source === 'fichier' && (
            <section className="flex flex-col gap-3 rounded-xl border border-line-soft p-4" aria-label="Importer un fichier utilisateur">
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Fichier .xlsx ou .csv UTF-8
                <input
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  onChange={(event) => {
                    const fichier = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    void lireFichier(fichier);
                  }}
                  className="min-h-10 text-[13px] text-ink file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:text-ink"
                  data-testid="fichier-utilisateurs-masse"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  taille="sm"
                  variante="secondaire"
                  onClick={() => telecharger('modele_utilisateurs.csv', new Blob([creerModeleCsv()], { type: 'text/csv;charset=utf-8' }))}
                >
                  Télécharger le modèle CSV
                </Button>
                <Button taille="sm" variante="secondaire" onClick={() => void telechargerModeleExcel()}>
                  Télécharger le modèle XLSX
                </Button>
              </div>
            </section>
          )}

          {source === 'coller' && (
            <section className="flex flex-col gap-3 rounded-xl border border-line-soft p-4" aria-label="Coller un tableau d’utilisateurs">
              <p className="m-0 text-[12px] text-muted">
                Collez un tableau tabulé ou CSV avec une ligne d’en-têtes. Les mêmes colonnes et contrôles s’appliquent au fichier.
              </p>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Tableau à coller
                <textarea
                  value={tableauColle}
                  onChange={(event) => setTableauColle(event.target.value)}
                  rows={5}
                  className={`${CLASSE_CHAMP} min-h-28 font-mono`}
                  data-testid="tableau-utilisateurs-colle"
                />
              </label>
              <Button
                variante="primaire"
                onClick={analyserCollage}
                disabled={!tableauColle.trim()}
                data-testid="analyser-tableau-utilisateurs"
              >
                Analyser le tableau
              </Button>
            </section>
          )}

          {source === 'annuaire' && (
            <section
              className="flex flex-col gap-3 rounded-xl border border-line-soft p-4"
              aria-label={`Personnes de l’annuaire ${session.projet.code}`}
            >
              <p className="m-0 text-[12px] text-muted">
                Sélectionnez les personnes à équiper. Un compte existant est proposé par nom complet (dans les deux sens) ou e-mail ;
                vérifiez les ambiguïtés avant de créer un doublon. Le rôle choisi s’applique aux nouveaux accès sur {session.projet.code} ;
                les droits existants sont conservés sauf modification explicite dans l’aperçu.
              </p>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Rôle des nouveaux accès
                <select
                  value={roleNouveauxAcces}
                  className={CLASSE_CHAMP}
                  data-testid="role-nouveaux-acces"
                  onChange={(event) => {
                    const role = ROLES.find((r) => r === event.currentTarget.value);
                    if (role) setRoleNouveauxAcces(role);
                  }}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {LIBELLES_ROLES[role]}
                    </option>
                  ))}
                </select>
              </label>
              {personnesDisponibles.length === 0 ? (
                <p className="m-0 text-[13px] text-muted">Aucune personne non liée dans l’annuaire du projet courant.</p>
              ) : (
                <div className="max-h-64 overflow-auto rounded-lg border border-line-soft">
                  {personnesDisponibles.map((personne) => (
                    <div
                      key={personne.id}
                      className="flex flex-wrap min-h-10 items-center gap-2 border-b border-line-soft p-3 text-[13px] last:border-0"
                    >
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectionAnnuaire.has(personne.id)}
                          onChange={(event) => {
                            const coche = event.currentTarget.checked;
                            setSelectionAnnuaire((actuel) => {
                              const prochain = new Set(actuel);
                              if (coche) prochain.add(personne.id);
                              else prochain.delete(personne.id);
                              return prochain;
                            });
                          }}
                        />
                        <span>
                          {nomComplet(personne)}
                          {personne.email ? ` · ${personne.email}` : ''}
                        </span>
                      </label>
                      <label className="flex items-center gap-2">
                        Accès pour {nomComplet(personne)}
                        <select
                          className={CLASSE_CHAMP}
                          value={choixCompte(personne)}
                          onChange={(e) => setComptesChoisis({ ...comptesChoisis, [personne.id]: e.target.value })}
                        >
                          <option value="">Choisir un compte (identité à vérifier)…</option>
                          <option value="__nouveau__">Créer un nouveau compte</option>
                          {utilisateurs
                            .filter((c) => !profilPourProjet(c, session.projet.code, personnesAnnuaire).personneId)
                            .map((c) => (
                              <option key={c.login} value={c.login}>
                                {c.nom} · {c.login}
                                {proposerComptesPersonne(personne, session.projet.code, [c], personnesAnnuaire).candidats.length
                                  ? ' · correspondance possible'
                                  : ''}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                  ))}
                </div>
              )}
              <Button
                variante="primaire"
                onClick={ajouterPersonnesSelectionnees}
                disabled={nombreSelectionne === 0 || choixManquants}
                data-testid="ajouter-selection-annuaire"
              >
                Ajouter la sélection à l’aperçu ({nombreSelectionne})
              </Button>
            </section>
          )}

          {tableau && correspondances && (
            <section className="flex flex-col gap-3 rounded-xl border border-line-soft p-4" aria-label="Correspondance des colonnes">
              <h3 className="m-0 text-[14px] font-semibold">Correspondance des colonnes</h3>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3">
                {CHAMPS_IMPORT_UTILISATEURS.map((champ) => (
                  <label key={champ} className="flex flex-col gap-1 text-[12px] text-muted">
                    {LIBELLES_CHAMPS[champ]}
                    {['identifiant', 'prenom', 'nom', 'projet'].includes(champ) ? ' · obligatoire' : ''}
                    <select
                      value={correspondances[champ] === null ? '' : String(correspondances[champ])}
                      onChange={(event) => modifierCorrespondance(champ, event.target.value)}
                      className={CLASSE_CHAMP}
                      data-testid={`correspondance-utilisateur-${champ}`}
                    >
                      <option value="">Non mappé</option>
                      {tableau.entetes.map((entete, index) => (
                        <option key={`${index}:${entete}`} value={index}>
                          {entete || `Colonne ${index + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {champsManquants.length > 0 && (
                <p role="alert" className="m-0 text-[12px] text-danger">
                  Colonnes obligatoires à associer : {champsManquants.map((champ) => LIBELLES_CHAMPS[champ]).join(', ')}.
                </p>
              )}
            </section>
          )}

          {lignes.length > 0 && (
            <>
              <fieldset className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-line-soft p-3">
                <legend className="px-1 text-[13px] font-medium">Mode de traitement</legend>
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="radio" checked={mode === 'ajouter'} onChange={() => setMode('ajouter')} />
                  Ajouter seulement · comptes existants inchangés
                </label>
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="radio" checked={mode === 'mettre-a-jour'} onChange={() => setMode('mettre-a-jour')} />
                  Mettre à jour les comptes sélectionnés
                </label>
              </fieldset>

              <label className="flex min-h-10 items-start gap-2 rounded-lg bg-surface-2 p-3 text-[13px]">
                <input
                  type="checkbox"
                  checked={creerPersonnesManquantes}
                  onChange={(event) => setCreerPersonnesManquantes(event.currentTarget.checked)}
                />
                Créer dans l’annuaire les personnes sans correspondance unique (sinon, le compte reste sans lien).
              </label>
              {roleAdminDansTableau && (
                <label className="flex min-h-10 items-start gap-2 rounded-lg border border-warning p-3 text-[13px]">
                  <input
                    type="checkbox"
                    checked={confirmerRolesAdmin}
                    onChange={(event) => setConfirmerRolesAdmin(event.currentTarget.checked)}
                  />
                  Je confirme explicitement les attributions du rôle Administrateur visibles dans l’aperçu.
                </label>
              )}

              {plan && (
                <section className="flex flex-col gap-3" aria-label="Aperçu du lot">
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <p className="m-0 rounded-lg bg-surface-2 p-3 text-[12px]">
                      <strong>{plan.comptesCrees}</strong> compte(s) à créer
                    </p>
                    <p className="m-0 rounded-lg bg-surface-2 p-3 text-[12px]">
                      <strong>{plan.comptesExistants}</strong> existant(s) à laisser inchangés
                    </p>
                    <p className="m-0 rounded-lg bg-surface-2 p-3 text-[12px]">
                      <strong>{plan.comptesMisAJour}</strong> compte(s) sélectionné(s) avec différences
                    </p>
                    <p className="m-0 rounded-lg bg-surface-2 p-3 text-[12px]">
                      <strong>{plan.lignesRejetees}</strong> ligne(s) rejetée(s) · {plan.personnesACreer} personne(s) à créer
                    </p>
                  </div>
                  {plan.droitsProposes > 0 && (
                    <p className="m-0 text-[12px] text-warning">
                      {plan.droitsProposes} rôle(s) non-Lecteur proposés : vérifiez les droits par projet.
                    </p>
                  )}
                  <div className="max-h-[34rem] overflow-auto rounded-xl border border-line-soft">
                    <table className="w-full border-collapse text-left text-[12px]">
                      <thead className="sticky top-0 bg-surface-2 text-muted">
                        <tr>
                          <th className="px-3 py-2">Ligne</th>
                          <th className="px-3 py-2">Compte / projet</th>
                          <th className="px-3 py-2">Rôle proposé</th>
                          <th className="px-3 py-2">État / différences</th>
                          <th className="px-3 py-2">Contrôles / arbitrage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.lignes.map((lignePlan) => {
                          const ligne = lignePlan.ligne;
                          const cle = cleLigne(ligne);
                          const valeurChoisie = arbitragesIdentite[cle] ?? '';
                          const compteExistant = contexteCharge.contexte.utilisateurs.some(
                            (utilisateur) => utilisateur.login === ligne.identifiant,
                          );
                          const choixPersonne =
                            lignePlan.candidatsPersonnes.length > 0 ||
                            lignePlan.erreurs.some((item) => item.includes('personne') || item.includes('identité'));
                          return (
                            <tr key={cle} className="border-t border-line-soft align-top">
                              <td className="px-3 py-2">{ligne.numero}</td>
                              <td className="px-3 py-2">
                                {mode === 'mettre-a-jour' && compteExistant && (
                                  <label className="mb-1 flex items-center gap-1">
                                    <input
                                      type="checkbox"
                                      checked={misesAJourSelectionnees.has(ligne.identifiant)}
                                      onChange={(event) => basculerCompte(ligne.identifiant, event.currentTarget.checked)}
                                      aria-label={`Sélectionner la mise à jour de ${ligne.identifiant}`}
                                      data-testid={`selection-mise-a-jour-${ligne.identifiant}-${ligne.projet}`}
                                    />
                                    Sélectionner la mise à jour
                                  </label>
                                )}
                                <strong>{ligne.identifiant}</strong>
                                <span className="block">
                                  {ligne.prenom} {ligne.nom} · {ligne.projet}
                                </span>
                                {ligne.email && <span className="block text-muted">{ligne.email}</span>}
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  value={ligne.role ?? (ligne.roleBrut.trim() ? '' : 'lecteur')}
                                  className={CLASSE_CHAMP}
                                  aria-label={`Rôle de ${ligne.identifiant} sur ${ligne.projet}`}
                                  data-testid={`role-import-${ligne.numero}-${ligne.projet}`}
                                  disabled={enCours}
                                  onChange={(event) => {
                                    const role = ROLES.find((r) => r === event.currentTarget.value);
                                    if (role) {
                                      setRolesChoisis({ ...rolesChoisis, [cle]: role });
                                      setConfirmerRolesAdmin(false);
                                    }
                                  }}
                                >
                                  {!ligne.role && ligne.roleBrut.trim() && <option value="">Rôle non reconnu</option>}
                                  {ROLES.map((role) => (
                                    <option key={role} value={role}>
                                      {LIBELLES_ROLES[role]}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                <span className={lignePlan.statut === 'invalide' ? 'font-semibold text-danger' : 'font-semibold text-ink'}>
                                  {lignePlan.statut === 'creation'
                                    ? 'À créer'
                                    : lignePlan.statut === 'mise-a-jour'
                                      ? 'À mettre à jour'
                                      : lignePlan.statut === 'existant'
                                        ? 'Existant · inchangé'
                                        : 'Rejetée'}
                                </span>
                                {lignePlan.changements.length > 0 && (
                                  <span className="block">Différences : {lignePlan.changements.join(', ')}</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {lignePlan.erreurs.map((message) => (
                                  <span key={message} className="mb-1 block text-danger">
                                    {message}
                                  </span>
                                ))}
                                {lignePlan.avertissements.map((message) => (
                                  <span key={message} className="mb-1 block text-warning">
                                    {message}
                                  </span>
                                ))}
                                {choixPersonne && (
                                  <label className="mt-1 block">
                                    <span className="sr-only">Arbitrer la personne de la ligne {ligne.numero}</span>
                                    <select
                                      value={valeurChoisie}
                                      onChange={(event) => modifierArbitrage(cle, event.target.value)}
                                      className={`${CLASSE_CHAMP} min-w-56`}
                                      data-testid={`arbitrage-utilisateur-${ligne.numero}-${ligne.projet}`}
                                    >
                                      <option value="">Choisir le rattachement…</option>
                                      <option value={CLE_AUCUN_RATTACHEMENT}>Conserver sans lien annuaire</option>
                                      {lignePlan.candidatsPersonnes.map((personne) => (
                                        <option key={personne.id} value={personne.id}>
                                          {nomComplet(personne)}
                                          {personne.email ? ` · ${personne.email}` : ''}
                                        </option>
                                      ))}
                                      {ligne.email && <option value={CLE_NOUVELLE_PERSONNE}>Créer une personne distincte</option>}
                                    </select>
                                  </label>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button onClick={onFermer} disabled={enCours} data-testid="annuler-import-utilisateurs">
                      Annuler sans écrire
                    </Button>
                    <Button
                      variante="primaire"
                      onClick={() => setConfirmationOuverte(true)}
                      disabled={enCours || lignesAConfirmer.length === 0}
                      data-testid="confirmer-import-utilisateurs"
                    >
                      {plan.lignesRejetees > 0 ? 'Confirmer les lignes valides' : 'Confirmer l’import'}
                    </Button>
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}

      {confirmationOuverte && plan && (
        <Dialog
          ouvert={confirmationOuverte}
          onFermer={() => setConfirmationOuverte(false)}
          titre="Confirmer l’import des utilisateurs"
          largeur={640}
          alerte
          data-testid="confirmation-import-utilisateurs"
          actions={
            <>
              <Button onClick={() => setConfirmationOuverte(false)} disabled={enCours}>
                Retour à l’aperçu
              </Button>
              <Button
                variante="primaire"
                onClick={() => void confirmerImport()}
                disabled={enCours}
                data-testid="appliquer-import-utilisateurs"
              >
                {enCours ? 'Écriture…' : 'Confirmer et écrire'}
              </Button>
            </>
          }
        >
          <p className="m-0 text-[13px]">
            Créer {plan.comptesCrees} compte(s), mettre à jour {plan.comptesMisAJour} compte(s) sélectionné(s) et créer{' '}
            {plan.personnesACreer} personne(s) d’annuaire. Les comptes recevront des mots de passe temporaires individuels.
            {plan.droitsProposes > 0 ? ` ${plan.droitsProposes} attribution(s) de rôle non-Lecteur sont également proposées.` : ''} Les
            comptes existants non sélectionnés resteront inchangés.
          </p>
          {plan.lignesRejetees > 0 && (
            <p className="m-0 text-[12px] text-warning">{plan.lignesRejetees} ligne(s) invalide(s) ne seront pas écrites.</p>
          )}
        </Dialog>
      )}
    </Card>
  );
}
