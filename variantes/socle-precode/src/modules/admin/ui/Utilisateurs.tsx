import { useMemo, useState } from 'react';
import { messageErreur, useDepot } from '@core/app/DepotProvider';
import { navigate, useRoute } from '@core/app/router';
import { registreActif } from '@core/registry';
import { useSession } from '@core/auth/ui/contexte';
import { hacherMotDePasse, genererMotDePasseTemporaire } from '@core/auth/crypto';
import { erreurLogin, LIBELLES_ROLES, normaliserLogin, ROLES } from '@core/auth/domain/comptes';
import { idAleatoire } from '@core/domain/ids';
import type { ProfilUtilisateur, Role, Utilisateur } from '@core/domain/types';
import { recordsDe, useApp } from '@core/store';
import { Banner, Button, Card, CardTitle, Drawer, Tag, useToast } from '@core/ui';
import { normaliser } from '@core/domain/normaliser';
import { ActionsComptes } from './ActionsComptes';
import type { Personne } from '@core/annuaire/domain/types';
import { projetsSansAdministrateur } from '../domain/administrateurs';
import { AjouterEnMasse } from './AjouterEnMasse';
import { emailDejaUtilise, personneCorrespondantParEmail, personnesParEmail, profilPourProjet, profilVide } from '../domain/profils';

type BrouillonUtilisateur = Pick<Utilisateur, 'nom' | 'personneId' | 'actif' | 'roles'> & {
  profilsProjet: Record<string, ProfilUtilisateur>;
};

const CLASSES_CHAMP = 'min-h-10 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';
const TABLE = 'w-full border-collapse text-left text-[13px]';

function dateFr(date: string | null): string {
  if (!date) return 'Jamais';
  const instant = new Date(date);
  return Number.isNaN(instant.getTime())
    ? 'Date inconnue'
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(instant);
}

function libellePersonne(personne: Personne): string {
  return [`${personne.prenom} ${personne.nom}`.trim(), personne.email || `ID ${personne.id}`, personne.entite]
    .filter((valeur): valeur is string => Boolean(valeur))
    .join(' · ');
}

class DernierAdministrateurError extends Error {
  constructor(codeProjet: string) {
    super(`Le projet ${codeProjet} doit conserver au moins un administrateur actif.`);
    this.name = 'DernierAdministrateurError';
  }
}

export function Utilisateurs() {
  const {
    emplacement: { query },
  } = useRoute();
  const depotEtat = useDepot();
  const depot = depotEtat?.depot ?? null;
  const session = useSession();
  const toast = useToast();
  const utilisateurs = useApp((etat) => recordsDe(etat, 'users'));
  const projets = useApp((etat) => recordsDe(etat, 'projets'));
  const personnes = useApp((etat) => recordsDe(etat, 'personnes'));
  const [loginSelectionne, setLoginSelectionne] = useState<string | null>(query.login ?? null);
  const [brouillon, setBrouillon] = useState<BrouillonUtilisateur | null>(null);
  const [creer, setCreer] = useState(false);
  const personnesImportees = (query.personnes ?? '').split(',').filter((id) => personnes.some((personne) => personne.id === id));
  const [ajouterEnMasse, setAjouterEnMasse] = useState(personnesImportees.length > 0);
  const [nouveauNom, setNouveauNom] = useState('');
  const [nouveauLogin, setNouveauLogin] = useState('');
  const [nouvellePersonne, setNouvellePersonne] = useState('');
  const [nouvelEmail, setNouvelEmail] = useState('');
  const [nouveauProjet, setNouveauProjet] = useState(session.projet.code);
  const [nouveauRole, setNouveauRole] = useState<Role>('lecteur');
  const [secret, setSecret] = useState<{ login: string; valeur: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [ficheOuverte, setFicheOuverte] = useState(!!query.login);
  const [recherche, setRecherche] = useState('');
  const [selectionMultiple, setSelectionMultiple] = useState<string[]>([]);

  const tries = useMemo(() => [...utilisateurs].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), [utilisateurs]);
  const selection = tries.find((utilisateur) => utilisateur.login === loginSelectionne) ?? tries[0] ?? null;
  const codesActifs = useMemo(() => new Set(projets.filter((projet) => projet.actif).map((projet) => projet.code)), [projets]);
  const annuaire = personnes as readonly Personne[];
  const codeProjetCourant = session.projet.code;
  const visibles = tries.filter((c) => normaliser(`${c.nom} ${c.login}`).includes(normaliser(recherche)));

  // Brouillon recopié du compte sélectionné quand la sélection, le projet ou l'annuaire changent
  // (ajusté pendant le rendu, sans effet en cascade).
  const [sourceBrouillon, setSourceBrouillon] = useState<{
    selection: Utilisateur | null;
    code: string;
    annuaire: readonly Personne[];
  } | null>(null);
  if (
    !sourceBrouillon ||
    sourceBrouillon.selection !== selection ||
    sourceBrouillon.code !== codeProjetCourant ||
    sourceBrouillon.annuaire !== annuaire
  ) {
    setSourceBrouillon({ selection, code: codeProjetCourant, annuaire });
    if (!selection) {
      setLoginSelectionne(null);
      setBrouillon(null);
    } else {
      if (loginSelectionne !== selection.login) setLoginSelectionne(selection.login);
      const profil = profilPourProjet(selection, codeProjetCourant, annuaire);
      setBrouillon({
        nom: selection.nom,
        personneId: selection.personneId,
        actif: selection.actif,
        roles: { ...selection.roles },
        profilsProjet: { ...selection.profilsProjet, [codeProjetCourant]: profil },
      });
    }
  }

  function selectionner(utilisateur: Utilisateur) {
    setLoginSelectionne(utilisateur.login);
    setFicheOuverte(true);
    setSecret(null);
    setErreur(null);
  }

  const profilEdite = brouillon?.profilsProjet[codeProjetCourant] ?? profilVide();

  function modifierProfil(modification: Partial<ProfilUtilisateur>) {
    setBrouillon((courant) =>
      courant
        ? {
            ...courant,
            profilsProjet: {
              ...courant.profilsProjet,
              [codeProjetCourant]: { ...profilEdite, ...modification },
            },
          }
        : courant,
    );
  }

  async function enregistrer() {
    if (!depot || !selection || !brouillon) return;
    const nom = brouillon.nom.trim();
    if (!nom) {
      setErreur('Le nom de l’utilisateur est obligatoire.');
      return;
    }
    const profil = brouillon.profilsProjet[codeProjetCourant];
    if (profil?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profil.email)) {
      setErreur('Saisissez une adresse e-mail valide ou laissez le champ vide.');
      return;
    }
    if (emailDejaUtilise(profil?.email ?? null, selection.login, codeProjetCourant, utilisateurs, annuaire)) {
      setErreur('Cette adresse e-mail est déjà utilisée par un autre compte sur ce projet.');
      return;
    }
    const misAJour: Utilisateur = {
      ...selection,
      ...brouillon,
      nom,
      personneId: profil?.personneId ?? null,
    };
    const nouvelleVersionAuthentification = idAleatoire('auth');
    setEnCours(true);
    setErreur(null);
    try {
      await depot.mutate(
        'users',
        (fichier) => {
          if (!fichier.records.some((utilisateur) => utilisateur.login === selection.login)) {
            throw new Error(`Le compte ${selection.login} n’existe plus.`);
          }
          if (emailDejaUtilise(profil?.email ?? null, selection.login, codeProjetCourant, fichier.records, annuaire)) {
            throw new Error('Cette adresse e-mail a été attribuée à un autre compte sur ce projet.');
          }
          const records = fichier.records.map((utilisateur) =>
            utilisateur.login === selection.login
              ? {
                  ...misAJour,
                  versionAuthentification:
                    utilisateur.actif === misAJour.actif ? utilisateur.versionAuthentification : nouvelleVersionAuthentification,
                }
              : utilisateur,
          );
          const projetsSansAdmin = projetsSansAdministrateur(fichier.records, records, [...codesActifs]);
          if (projetsSansAdmin.length > 0) throw new DernierAdministrateurError(projetsSansAdmin[0] ?? '');
          return { ...fichier, records };
        },
        { motif: `Modification du compte ${selection.login}` },
      );
      toast.afficher({ message: 'Le compte utilisateur a été enregistré.', ton: 'succes' });
      setBrouillon({
        nom,
        personneId: misAJour.personneId,
        actif: misAJour.actif,
        roles: { ...misAJour.roles },
        profilsProjet: { ...misAJour.profilsProjet },
      });
      if (selection.login === session.utilisateur.login && depot.adapter.kind !== 'memory') {
        window.location.reload();
      }
    } catch (e) {
      const message = messageErreur(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function creerUtilisateur() {
    if (!depot) return;
    const login = normaliserLogin(nouveauLogin);
    const problemeLogin = erreurLogin(login);
    if (problemeLogin) {
      setErreur(problemeLogin);
      return;
    }
    if (!nouveauNom.trim()) {
      setErreur('Le nom de l’utilisateur est obligatoire.');
      return;
    }
    if (nouvelEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nouvelEmail.trim())) {
      setErreur('Saisissez une adresse e-mail valide ou laissez le champ vide.');
      return;
    }
    if (emailDejaUtilise(nouvelEmail.trim() || null, login, codeProjetCourant, utilisateurs, annuaire)) {
      setErreur('Cette adresse e-mail est déjà utilisée par un autre compte sur ce projet.');
      return;
    }
    if (utilisateurs.some((utilisateur) => utilisateur.login === login)) {
      setErreur(`L’identifiant « ${login} » existe déjà.`);
      return;
    }
    if (!projets.some((projet) => projet.code === nouveauProjet)) {
      setErreur('Choisissez un projet pour attribuer le premier rôle.');
      return;
    }
    setEnCours(true);
    setErreur(null);
    try {
      const temporaire = genererMotDePasseTemporaire();
      const empreinte = await hacherMotDePasse(temporaire);
      const utilisateur: Utilisateur = {
        login,
        personneId: nouveauProjet === codeProjetCourant ? nouvellePersonne || null : null,
        profilsProjet: {
          [codeProjetCourant]: {
            personneId: nouvellePersonne || null,
            email: nouvelEmail.trim() || null,
          },
        },
        nom: nouveauNom.trim(),
        actif: true,
        ...empreinte,
        versionAuthentification: idAleatoire('auth'),
        doitChangerMotDePasse: true,
        roles: { [nouveauProjet]: nouveauRole },
        derniereConnexion: null,
      };
      await depot.mutate(
        'users',
        (fichier) => {
          if (fichier.records.some((compte) => compte.login === login)) {
            throw new Error(`L’identifiant « ${login} » a été créé depuis un autre poste.`);
          }
          if (emailDejaUtilise(nouvelEmail.trim() || null, login, codeProjetCourant, fichier.records, annuaire)) {
            throw new Error('Cette adresse e-mail a été attribuée à un autre compte sur ce projet.');
          }
          return { ...fichier, records: [...fichier.records, utilisateur] };
        },
        { motif: `Création du compte ${login}` },
      );
      setCreer(false);
      setNouveauNom('');
      setNouveauLogin('');
      setNouvellePersonne('');
      setNouvelEmail('');
      setSecret({ login, valeur: temporaire });
      setLoginSelectionne(login);
      setFicheOuverte(true);
      toast.afficher({ message: `Le compte ${login} a été créé. Transmettez son mot de passe temporaire.`, ton: 'succes' });
    } catch (e) {
      const message = messageErreur(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function reinitialiserMotDePasse() {
    if (!depot || !selection || selection.login === session.utilisateur.login) return;
    setEnCours(true);
    setErreur(null);
    try {
      const temporaire = genererMotDePasseTemporaire();
      const empreinte = await hacherMotDePasse(temporaire);
      const versionAuthentification = idAleatoire('auth');
      await depot.mutate(
        'users',
        (fichier) => ({
          ...fichier,
          records: fichier.records.map((utilisateur) =>
            utilisateur.login === selection.login
              ? {
                  ...utilisateur,
                  ...empreinte,
                  versionAuthentification,
                  doitChangerMotDePasse: true,
                }
              : utilisateur,
          ),
        }),
        { motif: `Réinitialisation du mot de passe de ${selection.login}` },
      );
      setSecret({ login: selection.login, valeur: temporaire });
      toast.afficher({ message: 'Le mot de passe temporaire est prêt ; il ne sera affiché qu’une fois.', ton: 'succes' });
    } catch (e) {
      const message = messageErreur(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  function changerRole(code: string, valeur: string) {
    if (!brouillon) return;
    const roles = { ...brouillon.roles };
    if (!valeur) delete roles[code];
    else roles[code] = valeur as Role;
    setBrouillon({ ...brouillon, roles });
  }

  const secretVisible = secret && secret.login === selection?.login ? secret.valeur : null;
  const personne = (id: string | null) => annuaire.find((item) => item.id === id);
  const correspondancesEmailCreation = personnesParEmail(nouvelEmail, annuaire);
  const correspondancesEmailEdition = personnesParEmail(profilEdite.email, annuaire);

  return (
    <div className="flex flex-col gap-4" data-testid="gestion-utilisateurs">
      <Card className="flex flex-col gap-4">
        <CardTitle
          titre="Utilisateurs"
          droite={
            <div className="flex flex-wrap gap-2">
              <Button
                taille="sm"
                onClick={() => {
                  setAjouterEnMasse(true);
                  setCreer(false);
                  setErreur(null);
                  setSecret(null);
                }}
                data-testid="ajouter-utilisateurs-masse"
              >
                Ajouter en masse
              </Button>
              <Button
                taille="sm"
                onClick={() => {
                  setCreer((visible) => !visible);
                  setFicheOuverte(false);
                  setAjouterEnMasse(false);
                  setErreur(null);
                  setSecret(null);
                }}
                data-testid="nouvel-utilisateur"
              >
                {creer ? 'Annuler la création' : 'Nouvel utilisateur'}
              </Button>
            </div>
          }
        />
        <p className="m-0 text-[13px] text-muted">
          Les comptes inactifs ne peuvent plus se connecter ; leur historique et leurs contributions sont conservés.
        </p>
        <p className="m-0 text-[13px] text-muted">
          « Lecteur » décrit les droits du compte, pas une fiche figée : sélectionnez son nom pour modifier ses droits ou son profil.
        </p>
        <Button className="self-start" onClick={() => navigate('/admin/annuaire')} data-testid="ouvrir-rattachements">
          Voir l’annuaire et rattacher les comptes existants
        </Button>
        {erreur && (
          <Banner ton="danger" titre="Le compte n’a pas pu être enregistré">
            {erreur}
          </Banner>
        )}
        {creer && (
          <Drawer
            ouvert
            onFermer={() => {
              if (!enCours) setCreer(false);
            }}
            titre="Nouvel utilisateur"
            surtitre="Administration · création"
            largeur={720}
          >
            {erreur && (
              <Banner ton="danger" titre="Création refusée">
                {erreur}
              </Banner>
            )}
            <section
              className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line-soft p-4 md:grid-cols-2"
              aria-label="Création d’un utilisateur"
            >
              <p className="m-0 text-[12px] text-muted md:col-span-2">
                Les coordonnées et défauts ci-dessous configurent le profil du projet actif ({session.projet.code}). Le rôle initial peut
                être attribué à un autre projet.
              </p>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Nom complet
                <input
                  value={nouveauNom}
                  onChange={(event) => setNouveauNom(event.target.value)}
                  className={CLASSES_CHAMP}
                  data-testid="nouvel-utilisateur-nom"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Identifiant
                <input
                  value={nouveauLogin}
                  onChange={(event) => setNouveauLogin(event.target.value)}
                  className={CLASSES_CHAMP}
                  autoComplete="off"
                  data-testid="nouvel-utilisateur-login"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Personne de l’annuaire
                <select
                  value={nouvellePersonne}
                  onChange={(event) => {
                    const id = event.target.value;
                    setNouvellePersonne(id);
                    setNouvelEmail(annuaire.find((item) => item.id === id)?.email ?? '');
                  }}
                  className={CLASSES_CHAMP}
                  data-testid="nouvel-utilisateur-personne"
                >
                  <option value="">Aucune personne liée</option>
                  {annuaire.map((item) => (
                    <option key={item.id} value={item.id}>
                      {libellePersonne(item)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                E-mail pour {session.projet.code}
                <input
                  type="email"
                  value={nouvelEmail}
                  onChange={(event) => {
                    const email = event.target.value;
                    setNouvelEmail(email);
                    const rapprochement = personneCorrespondantParEmail(email, annuaire);
                    if (rapprochement) setNouvellePersonne(rapprochement.id);
                    else if (personnesParEmail(email, annuaire).length > 1) setNouvellePersonne('');
                  }}
                  className={CLASSES_CHAMP}
                  data-testid="nouvel-utilisateur-email"
                />
              </label>
              {correspondancesEmailCreation.length > 1 && (
                <p role="status" className="m-0 text-[12px] text-warning md:col-span-2">
                  Plusieurs personnes ont cette adresse : choisissez le bon rattachement dans la liste.
                </p>
              )}
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Projet initial
                <select
                  value={nouveauProjet}
                  onChange={(event) => setNouveauProjet(event.target.value)}
                  className={CLASSES_CHAMP}
                  data-testid="nouvel-utilisateur-projet"
                >
                  {projets
                    .filter((projet) => projet.actif)
                    .map((projet) => (
                      <option key={projet.code} value={projet.code}>
                        {projet.nom}
                      </option>
                    ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Rôle initial
                <select
                  value={nouveauRole}
                  onChange={(event) => setNouveauRole(event.target.value as Role)}
                  className={CLASSES_CHAMP}
                  data-testid="nouvel-utilisateur-role"
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {LIBELLES_ROLES[role]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end">
                <Button
                  variante="primaire"
                  onClick={() => void creerUtilisateur()}
                  disabled={enCours || !depot}
                  data-testid="creer-utilisateur"
                >
                  {enCours ? 'Création…' : 'Créer et afficher le mot de passe'}
                </Button>
              </div>
            </section>
          </Drawer>
        )}
        <label className="flex flex-col gap-1 text-[13px]">
          Rechercher un utilisateur
          <input
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className={CLASSES_CHAMP}
            placeholder="Nom ou identifiant"
            data-testid="recherche-utilisateurs"
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button
            taille="sm"
            disabled={!visibles.length}
            onClick={() => setSelectionMultiple((avant) => [...new Set([...avant, ...visibles.map((c) => c.login)])])}
            data-testid="selectionner-utilisateurs-filtres"
          >
            Sélectionner les {visibles.length} résultats filtrés
          </Button>
          <Button taille="sm" disabled={!selectionMultiple.length} onClick={() => setSelectionMultiple([])}>
            Effacer la sélection
          </Button>
        </div>
        {selectionMultiple.length > 0 && (
          <ActionsComptes
            logins={selectionMultiple}
            onTermine={() => {
              setSelectionMultiple([]);
              setFicheOuverte(false);
            }}
          />
        )}
        {utilisateurs.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun compte utilisateur n’est enregistré.</p>
        ) : (
          <div className="max-h-[55vh] overflow-auto rounded-xl border border-line-soft" data-testid="liste-utilisateurs">
            <table className={TABLE}>
              <thead className="bg-surface-2 text-[12px] text-muted">
                <tr>
                  <th className="px-3 py-2">Sélection</th>
                  <th className="px-3 py-2">Utilisateur</th>
                  <th className="px-3 py-2">Identifiant</th>
                  <th className="px-3 py-2">Rôle · {session.projet.code}</th>
                  <th className="px-3 py-2">Statut</th>
                  <th className="px-3 py-2">Dernière connexion</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((utilisateur) => {
                  const profil = profilPourProjet(utilisateur, codeProjetCourant, annuaire);
                  const liee = personne(profil.personneId);
                  const role = utilisateur.roles[session.projet.code] ?? utilisateur.roles['*'];
                  const actif = ficheOuverte && utilisateur.login === (selection?.login ?? '');
                  return (
                    <tr key={utilisateur.login} className={actif ? 'bg-accent-soft' : 'border-t border-line-soft'}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Sélectionner ${utilisateur.login}`}
                          checked={selectionMultiple.includes(utilisateur.login)}
                          onChange={(e) =>
                            setSelectionMultiple((avant) =>
                              e.target.checked ? [...avant, utilisateur.login] : avant.filter((l) => l !== utilisateur.login),
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => selectionner(utilisateur)}
                          className="text-left font-medium text-ink underline-offset-2 hover:underline"
                          aria-current={actif ? 'true' : undefined}
                        >
                          {utilisateur.nom}
                          <span className="block text-[11px] font-normal text-muted">
                            {liee ? `${liee.prenom} ${liee.nom}` : 'Aucune personne liée'}
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2 font-mono text-[12px]">{utilisateur.login}</td>
                      <td className="px-3 py-2">{role ? LIBELLES_ROLES[role] : 'Sans accès'}</td>
                      <td className="px-3 py-2">
                        <Tag ton={utilisateur.actif ? 'succes' : 'neutre'}>{utilisateur.actif ? 'Actif' : 'Désactivé'}</Tag>
                      </td>
                      <td className="px-3 py-2 text-muted">{dateFr(utilisateur.derniereConnexion)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {utilisateurs.length > 0 && visibles.length === 0 && (
          <p role="status" className="m-0 text-[13px] text-muted">
            Aucun utilisateur ne correspond à la recherche.
          </p>
        )}
      </Card>

      {ajouterEnMasse && <AjouterEnMasse onFermer={() => setAjouterEnMasse(false)} personnesSelectionnees={personnesImportees} />}

      {selection && brouillon && (
        <Drawer
          ouvert={ficheOuverte}
          onFermer={() => {
            if (!enCours) {
              setFicheOuverte(false);
              setSecret(null);
              setErreur(null);
            }
          }}
          titre={selection.nom}
          surtitre={`Compte ${selection.login} · ${codeProjetCourant}`}
          largeur={720}
          data-testid="fiche-utilisateur"
          pied={
            <>
              <Button
                disabled={enCours}
                onClick={() => {
                  setFicheOuverte(false);
                  setSecret(null);
                  setErreur(null);
                }}
              >
                Fermer
              </Button>
              <Button
                variante="primaire"
                onClick={() => void enregistrer()}
                disabled={enCours || !depot}
                data-testid="enregistrer-utilisateur"
              >
                {enCours ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            {erreur && (
              <Banner ton="danger" titre="Action refusée">
                {erreur}
              </Banner>
            )}
            {secretVisible && (
              <Banner ton="succes" titre={`Mot de passe temporaire pour ${secret?.login}`}>
                <span className="font-mono font-semibold" data-testid="mot-de-passe-temporaire">
                  {secretVisible}
                </span>
                <span className="ml-2">
                  À transmettre à l’utilisateur ; il devra le changer à sa prochaine connexion. Ce secret ne sera plus affiché après avoir
                  quitté cette fiche.
                </span>
              </Banner>
            )}
            <CardTitle titre={`${selection.nom} · ${selection.login}`} />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Identifiant
                <input value={selection.login} readOnly className={`${CLASSES_CHAMP} bg-surface-2 font-mono`} />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Nom complet
                <input
                  value={brouillon.nom}
                  onChange={(event) => setBrouillon({ ...brouillon, nom: event.target.value })}
                  className={CLASSES_CHAMP}
                  data-testid="fiche-utilisateur-nom"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                Personne de l’annuaire · {session.projet.code}
                <select
                  value={profilEdite.personneId ?? ''}
                  onChange={(event) => {
                    const personneId = event.target.value || null;
                    const email = annuaire.find((item) => item.id === personneId)?.email ?? null;
                    modifierProfil({ personneId, email });
                  }}
                  className={CLASSES_CHAMP}
                  data-testid="fiche-utilisateur-personne"
                >
                  <option value="">Aucune personne liée</option>
                  {annuaire.map((item) => (
                    <option key={item.id} value={item.id}>
                      {libellePersonne(item)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-muted">
                E-mail
                <input
                  type="email"
                  value={profilEdite.email ?? ''}
                  onChange={(event) => {
                    const email = event.target.value || null;
                    const rapprochement = personneCorrespondantParEmail(email, annuaire);
                    if (rapprochement) modifierProfil({ email, personneId: rapprochement.id });
                    else {
                      modifierProfil({ email });
                      if (personnesParEmail(email, annuaire).length > 1) modifierProfil({ email, personneId: null });
                    }
                  }}
                  className={CLASSES_CHAMP}
                  data-testid="fiche-utilisateur-email"
                />
              </label>
              {correspondancesEmailEdition.length > 1 && (
                <p role="status" className="m-0 text-[12px] text-warning md:col-span-2">
                  Plusieurs personnes ont cette adresse : choisissez le rattachement manuellement.
                </p>
              )}
            </div>
            <p className="m-0 text-[12px] text-muted">
              Ces coordonnées concernent le projet actif. Le nom complet du compte est le nom d’affichage ; le rattachement à l’annuaire
              reste propre à ce projet.
            </p>
            <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line-soft p-3 md:grid-cols-2">
              <legend className="px-1 text-[13px] font-medium">Rôle par projet</legend>
              {[{ code: '*', nom: 'Tous les projets' }, ...projets.map((projet) => ({ code: projet.code, nom: projet.nom }))].map(
                ({ code, nom }) => (
                  <label key={code} className="flex flex-col gap-1 text-[12px] text-muted">
                    {nom}
                    <select
                      value={brouillon.roles[code] ?? ''}
                      onChange={(event) => changerRole(code, event.target.value)}
                      className={CLASSES_CHAMP}
                      data-testid={`role-${code}`}
                    >
                      <option value="">Sans accès</option>
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {LIBELLES_ROLES[role]}
                        </option>
                      ))}
                    </select>
                  </label>
                ),
              )}
            </fieldset>
            <label className="flex min-h-10 items-center gap-2 rounded-lg bg-surface-2 px-3 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={brouillon.actif}
                disabled={selection.login === session.utilisateur.login}
                onChange={(event) => {
                  const actif = event.currentTarget.checked;
                  setBrouillon((courant) => (courant ? { ...courant, actif } : courant));
                }}
                data-testid="fiche-utilisateur-actif"
              />
              Compte actif
            </label>
            {selection.login === session.utilisateur.login && (
              <p className="m-0 text-[12px] text-muted">Votre propre compte ne peut pas être désactivé depuis cette session.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => void reinitialiserMotDePasse()}
                disabled={enCours || selection.login === session.utilisateur.login || !depot}
                data-testid="reinitialiser-mot-de-passe"
              >
                {enCours ? 'Traitement…' : 'Réinitialiser le mot de passe'}
              </Button>
              <ActionsComptes
                suppressionSeule
                logins={[selection.login]}
                onTermine={() => {
                  setFicheOuverte(false);
                  setLoginSelectionne(null);
                  setSelectionMultiple([]);
                }}
              />
            </div>
            <p className="m-0 text-[12px] text-muted">
              Un compte désactivé ne peut plus se connecter ; ses données et l’historique restent intacts.
            </p>
          </div>
        </Drawer>
      )}

      <Card className="flex flex-col gap-3">
        <CardTitle titre="Ce que permet chaque rôle" />
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead className="bg-surface-2 text-[12px] text-muted">
              <tr>
                <th className="px-3 py-2">Action</th>
                {ROLES.map((role) => (
                  <th key={role} className="px-3 py-2">
                    {LIBELLES_ROLES[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {registreActif()
                .droits.map((d): [string, boolean[]] => [d.libelle, ROLES.map((role) => d.roles.includes(role))])
                .map(([action, droits]) => (
                  <tr key={String(action)} className="border-t border-line-soft">
                    <td className="px-3 py-2">{String(action)}</td>
                    {(droits as boolean[]).map((autorise, index) => (
                      <td key={index} className="px-3 py-2 text-center">
                        {autorise ? '✓' : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
