import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createJSONEditor, Mode, type Content } from 'vanilla-jsoneditor';
import 'vanilla-jsoneditor/themes/jse-theme-dark.css';
import type { LigneJournal, NomCollection } from '@core/domain/types';
import { useDepot, messageErreur } from '@core/app/DepotProvider';
import { useSession } from '@core/auth/ui/contexte';
import { Banner, Button, Card, CardTitle, Tag, useToast } from '@core/ui';
import { useApp } from '@core/store';
import {
  chargerDonneesAdministration,
  collectionsProjetAdmin,
  comparerSauvegarde,
  enregistrerProjetJson,
  fichiersProjetAdmin,
  filtrerJournalAdministration,
  forcerVerrouDepuisAdmin,
  lireObjetAlaDate,
  restaurerFichierDepuis,
  restaurerObjetDepuis,
  restaurerProjetDepuis,
  sauvegarderMaintenant as creerInstantaneManuel,
  type CleFichier,
  type Comparaison,
  type EtatVerrou,
  type InstantaneListe,
  type VerificationInstantane,
} from '../data/operations';
import { PurgeProjet } from './PurgeProjet';

const CHAMP = 'min-h-9 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';
const COLLECTIONS_PROJET = collectionsProjetAdmin();
const CLE_FICHIERS = fichiersProjetAdmin();

function dateFr(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function messageOperation(e: unknown): string {
  return e instanceof Error ? e.message : messageErreur(e);
}

function jsonDepuisContenu(contenu: Content): unknown {
  if ('json' in contenu) return contenu.json;
  try {
    return JSON.parse(contenu.text) as unknown;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'syntaxe incorrecte';
    throw new Error(`Le texte n’est pas un JSON valide : ${message}`);
  }
}

function contenuDepuisJson(json: unknown): Content {
  return { json };
}

export function Donnees() {
  const depotEtat = useDepot();
  const depot = depotEtat?.depot ?? null;
  const session = useSession();
  const toast = useToast();
  const aujourdhui = useApp((etat) => etat.ui.aujourdhui);
  const editorTarget = useRef<HTMLDivElement>(null);
  const editor = useRef<ReturnType<typeof createJSONEditor> | null>(null);
  const [instantanes, setInstantanes] = useState<InstantaneListe[]>([]);
  const [verifications, setVerifications] = useState<Record<string, VerificationInstantane>>({});
  const [verrous, setVerrous] = useState<(EtatVerrou & { nom: string })[]>([]);
  const [journal, setJournal] = useState<LigneJournal[]>([]);
  const [chargement, setChargement] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nomInstantane, setNomInstantane] = useState('');
  const [comparaison, setComparaison] = useState<Comparaison | null>(null);
  const [cleFichier, setCleFichier] = useState<CleFichier>('projet');
  const [collectionObjet, setCollectionObjet] = useState<NomCollection>('personnes');
  const [idObjet, setIdObjet] = useState('');
  const [dateObjet, setDateObjet] = useState(aujourdhui);
  const [aperçuObjet, setApercuObjet] = useState<unknown>(null);
  const [filtres, setFiltres] = useState({ texte: '', collection: '', user: '' });
  const [editeurOuvert, setEditeurOuvert] = useState(false);
  const [contenuEditeur, setContenuEditeur] = useState<Content | null>(null);
  const [themeSombre, setThemeSombre] = useState(() => document.documentElement.dataset.mode === 'sombre');

  const instantaneChoisi = instantanes.find((instantane) => instantane.nom === nomInstantane) ?? instantanes[0] ?? null;

  const actualiser = useCallback(async () => {
    if (!depot) return;
    setChargement(true);
    setErreur(null);
    try {
      const donnees = await chargerDonneesAdministration(depot);
      setInstantanes(donnees.instantanes);
      setNomInstantane((actuel) =>
        donnees.instantanes.some((instantane) => instantane.nom === actuel) ? actuel : (donnees.instantanes[0]?.nom ?? ''),
      );
      setVerifications(donnees.verifications);
      setVerrous(donnees.verrous);
      setJournal(donnees.journal);
    } catch (e) {
      setErreur(messageOperation(e));
    } finally {
      setChargement(false);
    }
  }, [depot]);

  useEffect(() => {
    // Chargement initial asynchrone (indicateur de chargement compris dans la tâche).
    void (async () => {
      await actualiser();
    })();
  }, [actualiser]);

  useEffect(() => {
    const actualiserTheme = () => setThemeSombre(document.documentElement.dataset.mode === 'sombre');
    const observateur = new MutationObserver(actualiserTheme);
    observateur.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    return () => observateur.disconnect();
  }, []);

  useEffect(() => {
    if (!editeurOuvert || !depot || !editorTarget.current) return;
    let actif = true;
    let instance: ReturnType<typeof createJSONEditor> | null = null;
    void depot
      .load('projet', { recharger: true })
      .then((projet) => {
        if (!actif || !editorTarget.current) return;
        const initial = contenuDepuisJson(projet);
        setContenuEditeur(initial);
        instance = createJSONEditor({
          target: editorTarget.current,
          props: {
            content: initial,
            mode: 'tree',
            mainMenuBar: true,
            navigationBar: true,
            statusBar: true,
            askToFormat: false,
            onChange: (nouveau: Content) => {
              if (actif) setContenuEditeur(nouveau);
            },
          },
        });
        editor.current = instance;
      })
      .catch((e: unknown) => {
        if (actif) setErreur(messageOperation(e));
      });
    return () => {
      actif = false;
      editor.current = null;
      if (instance) void instance.destroy();
    };
  }, [editeurOuvert, depot]);

  async function sauvegarderMaintenant() {
    if (!depot) return;
    setEnCours(true);
    setErreur(null);
    try {
      const cree = await creerInstantaneManuel(depot);
      await actualiser();
      toast.afficher({ message: `Instantané créé : ${cree.nom}.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function comparer(nom = instantaneChoisi?.nom) {
    if (!depot || !nom) return;
    setEnCours(true);
    setErreur(null);
    try {
      setComparaison(await comparerSauvegarde(depot, nom));
    } catch (e) {
      setErreur(messageOperation(e));
    } finally {
      setEnCours(false);
    }
  }

  async function restaurerTout(nom = instantaneChoisi?.nom) {
    if (
      !depot ||
      !nom ||
      !window.confirm(`Restaurer tout le projet depuis l’instantané ${nom} ? Une sauvegarde avant restauration sera créée.`)
    )
      return;
    setEnCours(true);
    setErreur(null);
    try {
      const resultat = await restaurerProjetDepuis(depot, nom);
      await actualiser();
      toast.afficher({ message: `Projet restauré. Sauvegarde de sécurité : ${resultat.avantRestauration}.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function restaurerUnFichier() {
    if (
      !depot ||
      !instantaneChoisi ||
      !window.confirm(`Restaurer ${cleFichier} depuis ${instantaneChoisi.nom} ? Une sauvegarde sera créée avant.`)
    )
      return;
    setEnCours(true);
    setErreur(null);
    try {
      const resultat = await restaurerFichierDepuis(depot, instantaneChoisi.nom, cleFichier);
      await actualiser();
      toast.afficher({ message: `${cleFichier} restauré. Sauvegarde de sécurité : ${resultat.avantRestauration}.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function previsualiserObjet() {
    if (!depot || !idObjet.trim() || !dateObjet) return;
    setEnCours(true);
    setErreur(null);
    try {
      const valeur = await lireObjetAlaDate(depot, collectionObjet, idObjet.trim(), `${dateObjet}T23:59:59.999Z`);
      setApercuObjet(valeur.valeur);
      toast.afficher({
        message: `${idObjet.trim()} reconstitué à la date choisie (${valeur.lignes} ligne(s) de journal rejouée(s)).`,
        ton: 'succes',
      });
    } catch (e) {
      setApercuObjet(null);
      setErreur(messageOperation(e));
    } finally {
      setEnCours(false);
    }
  }

  async function restaurerUnObjet() {
    if (!depot || !idObjet.trim() || !dateObjet) return;
    if (!window.confirm(`Restaurer ${idObjet.trim()} au ${dateObjet} ? Un instantané avant restauration sera créé.`)) return;
    setEnCours(true);
    setErreur(null);
    try {
      const resultat = await restaurerObjetDepuis(depot, collectionObjet, idObjet.trim(), `${dateObjet}T23:59:59.999Z`);
      setApercuObjet(resultat.valeur);
      await actualiser();
      toast.afficher({ message: `${idObjet.trim()} restauré. Sauvegarde de sécurité : ${resultat.avantRestauration}.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function forcerVerrou(nom: string) {
    if (!depot) return;
    const cle = CLE_FICHIERS.find((fichier) => fichier.cle === nom)?.cle;
    if (!cle || !window.confirm(`Forcer le déverrouillage de ${nom} ? L’action sera inscrite au journal.`)) return;
    setEnCours(true);
    setErreur(null);
    try {
      await forcerVerrouDepuisAdmin(depot, nom);
      await actualiser();
      toast.afficher({ message: `Verrou ${nom} supprimé et action journalisée.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function appliquerFiltres() {
    if (!depot) return;
    setEnCours(true);
    setErreur(null);
    try {
      setJournal(await filtrerJournalAdministration(depot, filtres));
    } catch (e) {
      setErreur(messageOperation(e));
    } finally {
      setEnCours(false);
    }
  }

  async function enregistrerJson() {
    if (!depot) return;
    setEnCours(true);
    setErreur(null);
    try {
      const contenuCourant = editor.current?.get() ?? contenuEditeur;
      if (!contenuCourant) throw new Error('L’éditeur JSON n’est pas encore prêt.');
      const sauvegarde = await enregistrerProjetJson(depot, jsonDepuisContenu(contenuCourant));
      const nouveauContenu = contenuDepuisJson(sauvegarde);
      setContenuEditeur(nouveauContenu);
      await editor.current?.updateProps({ content: nouveauContenu });
      toast.afficher({ message: 'Les listes du projet ont été validées et enregistrées.', ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  const entreesJournal = useMemo(() => journal.slice(0, 200), [journal]);
  const actifRole = session.role;

  return (
    <div className="flex flex-col gap-4" data-testid="gestion-donnees">
      {erreur && (
        <Banner ton="danger" titre="L’opération sur les données a échoué">
          {erreur}
        </Banner>
      )}
      <Card className="flex flex-col gap-3">
        <CardTitle
          titre="Verrous actifs"
          droite={
            <Button taille="sm" onClick={() => void actualiser()} disabled={chargement}>
              Actualiser
            </Button>
          }
        />
        {!depot && <p className="m-0 text-[13px] text-muted">Le dépôt du projet est indisponible.</p>}
        {verrous.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun fichier n’est actuellement verrouillé dans ce projet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-surface-2 text-[12px] text-muted">
                <tr>
                  <th className="px-3 py-2">Fichier</th>
                  <th className="px-3 py-2">Détenteur</th>
                  <th className="px-3 py-2">Poste</th>
                  <th className="px-3 py-2">État</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {verrous.map((verrou) => (
                  <tr key={verrou.nom} className="border-t border-line-soft">
                    <td className="px-3 py-2 font-mono">{verrou.nom}</td>
                    <td className="px-3 py-2">{verrou.contenu?.nom ?? verrou.contenu?.user ?? 'Détenteur inconnu'}</td>
                    <td className="px-3 py-2">{verrou.contenu?.poste ?? 'Inconnu'}</td>
                    <td className="px-3 py-2">
                      <Tag ton={verrou.expire ? 'danger' : 'neutre'}>
                        {verrou.expire
                          ? 'Expiré'
                          : `Depuis ${dateFr(verrou.contenu?.since ?? new Date(verrou.lastModified).toISOString())}`}
                      </Tag>
                    </td>
                    <td className="px-3 py-2">
                      <Button
                        taille="sm"
                        onClick={() => void forcerVerrou(verrou.nom)}
                        disabled={enCours || actifRole !== 'admin'}
                        aria-label={`Forcer le déverrouillage de ${verrou.nom}`}
                      >
                        Forcer le déverrouillage
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3" data-testid="historique-instantanes">
        <CardTitle
          titre="Historique des sauvegardes"
          droite={
            <Button
              variante="primaire"
              onClick={() => void sauvegarderMaintenant()}
              disabled={enCours || chargement || !depot}
              data-testid="sauvegarder-maintenant"
            >
              {enCours ? 'Traitement…' : 'Sauvegarder maintenant'}
            </Button>
          }
        />
        <p className="m-0 text-[13px] text-muted">
          Les instantanés sont vérifiés par SHA-256. Toute restauration crée automatiquement une sauvegarde avant de modifier le projet.
        </p>
        {chargement && (
          <p role="status" className="m-0 text-[13px] text-muted">
            Lecture des sauvegardes et du journal…
          </p>
        )}
        {instantanes.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun instantané n’a encore été créé.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-surface-2 text-[12px] text-muted">
                <tr>
                  <th className="px-3 py-2">Instantané</th>
                  <th className="px-3 py-2">Déclenché par</th>
                  <th className="px-3 py-2">Contenu</th>
                  <th className="px-3 py-2">Intégrité</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {instantanes.map((instantane) => {
                  const verification = verifications[instantane.nom];
                  const manifeste = verification?.manifeste;
                  const nombreObjets = manifeste?.fichiers.reduce((total, fichier) => total + fichier.records, 0) ?? null;
                  const selecte = instantane.nom === instantaneChoisi?.nom;
                  return (
                    <tr key={instantane.nom} className={selecte ? 'bg-accent-soft' : 'border-t border-line-soft'}>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNomInstantane(instantane.nom);
                            setComparaison(null);
                          }}
                          aria-pressed={selecte}
                          className="text-left font-mono hover:underline"
                        >
                          {dateFr(verification?.manifeste?.date ?? instantane.date)}
                          <span className="block font-sans text-[11px] text-muted">{instantane.motif}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2">{manifeste?.user ?? '—'}</td>
                      <td className="px-3 py-2">
                        {nombreObjets === null ? '—' : `${nombreObjets} objets · ${manifeste?.fichiers.length ?? 0} fichiers`}
                      </td>
                      <td className="px-3 py-2">
                        {!verification ? (
                          <Tag ton={instantane.complet ? 'neutre' : 'danger'}>{instantane.complet ? 'Vérification…' : 'Incomplet'}</Tag>
                        ) : (
                          <Tag ton={verification.valide ? 'succes' : 'danger'}>
                            {verification.valide ? 'SHA-256 ✓' : `Invalide · ${verification.problemes.join(', ')}`}
                          </Tag>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            taille="sm"
                            onClick={() => {
                              setNomInstantane(instantane.nom);
                              void comparer(instantane.nom);
                            }}
                            disabled={enCours || !instantane.complet}
                            data-testid={`comparer-${instantane.nom}`}
                          >
                            Comparer
                          </Button>
                          <Button
                            taille="sm"
                            onClick={() => {
                              setNomInstantane(instantane.nom);
                              void restaurerTout(instantane.nom);
                            }}
                            disabled={enCours || actifRole !== 'admin' || !instantane.complet}
                          >
                            Restaurer le projet
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {instantaneChoisi && (
          <section
            className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line-soft p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end"
            aria-label="Restauration ciblée"
          >
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Fichier à restaurer
              <select
                value={cleFichier}
                onChange={(event) => setCleFichier(event.target.value as CleFichier)}
                className={CHAMP}
                data-testid="fichier-a-restaurer"
              >
                {CLE_FICHIERS.map((fichier) => (
                  <option key={fichier.cle} value={fichier.cle}>
                    {fichier.nom}
                  </option>
                ))}
              </select>
            </label>
            <Button
              onClick={() => void restaurerUnFichier()}
              disabled={enCours || actifRole !== 'admin' || !instantaneChoisi.complet}
              data-testid="restaurer-fichier"
            >
              Restaurer le fichier sélectionné
            </Button>
          </section>
        )}
        {comparaison && (
          <section className="rounded-xl border border-line-soft bg-surface-2 p-3" aria-live="polite" data-testid="resultat-comparaison">
            <h3 className="m-0 text-[14px] font-semibold">Comparaison · {comparaison.instantane}</h3>
            <p className="mb-2 mt-1 text-[13px] text-muted">
              {comparaison.totaux.crees} créé(s), {comparaison.totaux.modifies} modifié(s), {comparaison.totaux.supprimes} supprimé(s)
              depuis cet instantané.
            </p>
            {comparaison.fichiers
              .filter((fichier) => fichier.changements.length || fichier.illisible)
              .map((fichier) => (
                <p key={fichier.fichier} className="m-0 text-[12px]">
                  {fichier.fichier} · {fichier.changements.length} changement(s)
                  {fichier.illisible ? ` · fichier ${fichier.illisible} illisible` : ''}
                </p>
              ))}
            {comparaison.nonGeres.length > 0 && (
              <p className="m-0 mt-1 text-[12px] text-muted">Fichiers non gérés ignorés : {comparaison.nonGeres.join(', ')}</p>
            )}
          </section>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle titre="Restaurer un objet à une date" />
        <p className="m-0 text-[13px] text-muted">
          Reconstitue l’objet avec l’instantané antérieur le plus proche et les lignes de journal jusqu’à la fin de la date choisie.
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-4">
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            Collection
            <select
              value={collectionObjet}
              onChange={(event) => setCollectionObjet(event.target.value as NomCollection)}
              className={CHAMP}
              data-testid="collection-objet"
            >
              {COLLECTIONS_PROJET.map((collection) => (
                <option key={collection.nom} value={collection.nom}>
                  {collection.fichier}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            Identifiant
            <input
              value={idObjet}
              onChange={(event) => setIdObjet(event.target.value)}
              placeholder="ex. ANO-031"
              className={CHAMP}
              data-testid="id-objet-restauration"
            />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            Date
            <input
              type="date"
              value={dateObjet}
              onChange={(event) => setDateObjet(event.target.value)}
              className={CHAMP}
              data-testid="date-objet-restauration"
            />
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <Button onClick={() => void previsualiserObjet()} disabled={enCours || !idObjet.trim()} data-testid="previsualiser-objet">
              Comparer
            </Button>
            <Button
              variante="primaire"
              onClick={() => void restaurerUnObjet()}
              disabled={enCours || actifRole !== 'admin' || !idObjet.trim()}
              data-testid="restaurer-objet"
            >
              Restaurer
            </Button>
          </div>
        </div>
        {aperçuObjet !== null && (
          <pre className="m-0 max-h-64 overflow-auto rounded-lg bg-surface-2 p-3 text-[12px]" data-testid="apercu-objet">
            {JSON.stringify(aperçuObjet, null, 2)}
          </pre>
        )}
      </Card>

      <Card className="flex flex-col gap-3" data-testid="journal-modifications">
        <CardTitle titre="Journal des modifications" />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            Recherche (identifiant, auteur ou motif)
            <input
              value={filtres.texte}
              onChange={(event) => setFiltres({ ...filtres, texte: event.target.value })}
              className={CHAMP}
              data-testid="filtre-journal-texte"
            />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            Collection
            <select
              value={filtres.collection}
              onChange={(event) => setFiltres({ ...filtres, collection: event.target.value })}
              className={CHAMP}
              data-testid="filtre-journal-collection"
            >
              <option value="">Toutes</option>
              {CLE_FICHIERS.map((fichier) => (
                <option key={fichier.cle} value={fichier.cle}>
                  {fichier.cle}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-muted">
            Auteur
            <input
              value={filtres.user}
              onChange={(event) => setFiltres({ ...filtres, user: event.target.value })}
              className={CHAMP}
              data-testid="filtre-journal-auteur"
            />
          </label>
          <div className="flex items-end">
            <Button onClick={() => void appliquerFiltres()} disabled={enCours} data-testid="appliquer-filtres-journal">
              Filtrer
            </Button>
          </div>
        </div>
        {entreesJournal.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucune ligne de journal ne correspond aux filtres.</p>
        ) : (
          <div className="max-h-80 overflow-auto rounded-lg border border-line-soft">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="sticky top-0 bg-surface-2 text-muted">
                <tr>
                  <th className="px-2 py-2">Date</th>
                  <th className="px-2 py-2">Auteur</th>
                  <th className="px-2 py-2">Collection / ID</th>
                  <th className="px-2 py-2">Action</th>
                  <th className="px-2 py-2">Motif</th>
                </tr>
              </thead>
              <tbody>
                {entreesJournal.map((ligne, index) => (
                  <tr key={`${ligne.ts}-${ligne.collection}-${ligne.id}-${index}`} className="border-t border-line-soft">
                    <td className="whitespace-nowrap px-2 py-1.5">{dateFr(ligne.ts)}</td>
                    <td className="px-2 py-1.5">{ligne.user}</td>
                    <td className="px-2 py-1.5 font-mono">
                      {ligne.collection} · {ligne.id}
                    </td>
                    <td className="px-2 py-1.5">{ligne.action}</td>
                    <td className="px-2 py-1.5">{ligne.motif ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle titre="Listes du projet et éditeur JSON" />
        <p className="m-0 text-[13px] text-muted">
          Le fichier <span className="font-mono">projet.json</span> contient les listes de valeurs du projet (rubrique{' '}
          <span className="font-mono">listes</span>, par exemple{' '}
          <span className="font-mono">{'"categories": ["Matériel", "Logiciel"]'}</span>) et les réglages de l’import Excel. Une liste
          absente ou vide reprend les valeurs par défaut du module. Le fichier est vérifié avant chaque écriture.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setEditeurOuvert((ouvert) => !ouvert);
              setErreur(null);
            }}
            data-testid="ouvrir-editeur-json"
          >
            {editeurOuvert ? 'Fermer l’éditeur JSON' : 'Ouvrir l’éditeur JSON'}
          </Button>
          {editeurOuvert && (
            <>
              <Button taille="sm" onClick={() => void editor.current?.updateProps({ mode: Mode.tree })} data-testid="mode-json-arbre">
                Arbre
              </Button>
              <Button taille="sm" onClick={() => void editor.current?.updateProps({ mode: Mode.table })} data-testid="mode-json-tableau">
                Tableau
              </Button>
              <Button taille="sm" onClick={() => void editor.current?.updateProps({ mode: Mode.text })} data-testid="mode-json-texte">
                Texte
              </Button>
              <Button
                variante="primaire"
                onClick={() => void enregistrerJson()}
                disabled={enCours || !contenuEditeur || !depot}
                data-testid="enregistrer-json"
              >
                Valider et enregistrer
              </Button>
            </>
          )}
        </div>
        {editeurOuvert && (
          <div
            ref={editorTarget}
            className={`min-h-[420px] overflow-hidden rounded-xl border border-line-soft bg-surface ${themeSombre ? 'jse-theme-dark' : ''}`}
            aria-label="Éditeur de projet.json"
            data-testid="editeur-json"
          />
        )}
      </Card>

      <PurgeProjet onTermine={actualiser} />
    </div>
  );
}
