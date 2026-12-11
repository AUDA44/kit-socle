/**
 * Bandeaux du dépôt, au-dessus du contenu de la page : attente de verrou, verrou occupé (Forcer le
 * déverrouillage), fichier invalide (Restaurer la dernière copie), changements reçus d'autres postes.
 */
import { useState } from 'react';
import { Banner, Button, Dialog, useToast } from '@core/ui';
import { FICHIERS_COLLECTIONS } from '@core/domain/collections';
import { Instantanes, type InstantaneListe } from '@core/storage/snapshots';
import { comparerInstantane, restaurerFichier, type ComparaisonFichier } from '@core/storage/restauration';
import type { CopieFichier } from '@core/storage/backups';
import type { CleFichier } from '@core/storage/repository';
import { messageErreur, useDepot, type AttenteVerrou, type FichierInvalide, type VerrouBloquant } from './DepotProvider';
import type { ResumeChangements } from '@core/storage/sync';

const FORMAT_COPIE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

/** « 20/10/2026 10:00 » (heure locale). */
export function dateCopie(copie: CopieFichier): string {
  return FORMAT_COPIE.format(new Date(copie.date));
}

export interface BandeauxDepotVueProps {
  attente: AttenteVerrou | null;
  verrou: VerrouBloquant | null;
  invalides: readonly FichierInvalide[];
  changements: ResumeChangements | null;
  peutForcer: boolean;
  /** Droit « donnees.restaurer » ; vrai par défaut. */
  peutRestaurer?: boolean;
  onForcer: (cle: CleFichier) => Promise<void>;
  onRestaurer: (cle: CleFichier) => Promise<void>;
  onInstantane?: (cle: CleFichier) => Promise<void>;
  onFermerVerrou: () => void;
  onFermerChangements: () => void;
}

/** Présentation des bandeaux (sans état propre hors « opération en cours »). */
export function BandeauxDepotVue({
  attente,
  verrou,
  invalides,
  changements,
  peutForcer,
  peutRestaurer = true,
  onForcer,
  onRestaurer,
  onInstantane,
  onFermerVerrou,
  onFermerChangements,
}: BandeauxDepotVueProps) {
  const [enCours, setEnCours] = useState<string | null>(null);
  const executer = async (cle: string, action: () => Promise<void>) => {
    setEnCours(cle);
    try {
      await action();
    } finally {
      setEnCours(null);
    }
  };

  if (!attente && !verrou && invalides.length === 0 && !changements) return null;

  return (
    <div className="mb-4 flex flex-col gap-2.5" data-testid="bandeaux-depot">
      {invalides.map((i) => (
        <Banner
          key={i.cle}
          ton="danger"
          titre={`${i.fichier} est illisible : rien n’a été écrit`}
          data-testid="bandeau-fichier-invalide"
          actions={
            peutRestaurer ? (
              <div className="flex flex-wrap gap-2">
                {i.copie && (
                  <Button
                    taille="sm"
                    variante="primaire"
                    icone="annuler"
                    disabled={enCours !== null}
                    onClick={() => void executer(`restaurer-${i.cle}`, () => onRestaurer(i.cle))}
                    data-testid="restaurer-copie"
                  >
                    Restaurer la dernière copie ({dateCopie(i.copie)})
                  </Button>
                )}
                {onInstantane && (i.cle === 'projet' || FICHIERS_COLLECTIONS[i.cle]?.niveau === 'projet') && (
                  <Button
                    taille="sm"
                    disabled={enCours !== null}
                    onClick={() => void executer(`instantane-${i.cle}`, () => onInstantane(i.cle))}
                    data-testid={`restaurer-instantane-${i.cle}`}
                  >
                    Choisir un instantané
                  </Button>
                )}
              </div>
            ) : undefined
          }
        >
          {i.erreur.message}
          {i.copie === null && ' Aucune copie locale valide n’est disponible.'}
          {!peutRestaurer && ' Demandez à un chef de projet ou à un administrateur de restaurer ce fichier.'}
        </Banner>
      ))}
      {verrou && (
        <Banner
          ton="verrou"
          titre="Fichier verrouillé"
          data-testid="bandeau-verrou"
          onFermer={onFermerVerrou}
          actions={
            peutForcer ? (
              <Button
                taille="sm"
                variante="danger"
                disabled={enCours !== null}
                onClick={() => void executer('forcer', () => onForcer(verrou.cle))}
                data-testid="forcer-deverrouillage"
              >
                Forcer le déverrouillage
              </Button>
            ) : undefined
          }
        >
          {verrou.message}
        </Banner>
      )}
      {attente && !verrou && (
        <Banner ton="verrou" titre={`En attente du verrou de ${attente.fichier}…`} data-testid="bandeau-attente-verrou">
          {attente.verrou
            ? `Fichier en cours d’écriture par ${attente.verrou.nom ?? attente.verrou.user} (${attente.verrou.poste}).`
            : 'Fichier en cours d’écriture par un autre poste.'}
        </Banner>
      )}
      {changements && (
        <Banner ton="info" titre="Changements reçus" onFermer={onFermerChangements} data-testid="bandeau-changements">
          {changements.texte}
        </Banner>
      )}
    </div>
  );
}

/** Bandeaux branchés sur le dépôt courant (sous `<DepotProvider>`). */
export function BandeauxDepot() {
  const etat = useDepot();
  const { afficher } = useToast();
  const [cle, setCle] = useState<CleFichier | null>(null);
  const [instantanes, setInstantanes] = useState<InstantaneListe[]>([]);
  const [nom, setNom] = useState('');
  const [comparaison, setComparaison] = useState<ComparaisonFichier | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const erreurLisible = (e: unknown) => (e instanceof Error ? e.message : messageErreur(e));
  if (!etat) return null;
  const depot = etat.depot;
  const fermer = () => {
    if (!enCours) setCle(null);
  };
  const comparer = async () => {
    if (!depot || !cle || !nom || !etat.peutRestaurer) return;
    setEnCours(true);
    setComparaison(null);
    setErreur(null);
    try {
      const resultat = await comparerInstantane(depot, new Instantanes(depot), nom);
      const fichier = resultat.fichiers.find((f) => f.cle === cle);
      if (!fichier || fichier.illisible === 'instantane')
        throw new Error('Cet instantané ne contient pas de version valide du fichier. Choisissez-en un autre.');
      setComparaison(fichier);
    } catch (e) {
      setErreur(erreurLisible(e));
    } finally {
      setEnCours(false);
    }
  };
  const confirmer = async () => {
    if (!depot || !cle || !nom || !comparaison || !etat.peutRestaurer) return;
    setEnCours(true);
    setErreur(null);
    try {
      const resultat = await restaurerFichier(depot, new Instantanes(depot), nom, cle);
      setCle(null);
      afficher({ ton: 'succes', message: `Fichier restauré. Instantané de sécurité : ${resultat.avantRestauration}.` });
    } catch (e) {
      setErreur(erreurLisible(e));
    } finally {
      setEnCours(false);
    }
  };
  return (
    <>
      <BandeauxDepotVue
        attente={etat.attente}
        verrou={etat.verrou}
        invalides={etat.invalides}
        changements={etat.changements}
        peutForcer={etat.peutForcer}
        peutRestaurer={etat.peutRestaurer}
        onInstantane={async (fichier) => {
          if (!depot || !etat.peutRestaurer) return;
          setCle(fichier);
          setInstantanes([]);
          setNom('');
          setComparaison(null);
          setErreur(null);
          setEnCours(true);
          try {
            const liste = await new Instantanes(depot).lister();
            setInstantanes(liste);
            setNom(liste.find((i) => i.complet)?.nom ?? '');
          } catch (e) {
            setErreur(erreurLisible(e));
          } finally {
            setEnCours(false);
          }
        }}
        onForcer={async (cle) => {
          try {
            await etat.forcerDeverrouillage(cle);
            afficher({ ton: 'succes', message: 'Verrou supprimé. Le déverrouillage est tracé au journal.' });
          } catch (e) {
            afficher({ ton: 'erreur', message: messageErreur(e) });
          }
        }}
        onRestaurer={async (cle) => {
          try {
            const copie = await etat.restaurer(cle);
            afficher({ ton: 'succes', message: `Copie du ${dateCopie(copie)} restaurée.` });
          } catch (e) {
            afficher({ ton: 'erreur', message: messageErreur(e) });
          }
        }}
        onFermerVerrou={etat.fermerVerrou}
        onFermerChangements={etat.fermerChangements}
      />
      <Dialog
        ouvert={cle !== null}
        onFermer={fermer}
        titre={`Restaurer ${cle ? (depot?.fichier(cle) ?? cle) : ''} depuis un instantané`}
        description="Seul ce fichier sera remplacé. Un instantané de sécurité conservera l’état actuel, même illisible, avant toute écriture."
        data-testid="dialog-restaurer-instantane"
        actions={
          <>
            <Button onClick={fermer} disabled={enCours}>
              Annuler
            </Button>
            <Button
              onClick={() => void comparer()}
              disabled={enCours || !nom || !etat.peutRestaurer}
              data-testid="comparer-instantane-bandeau"
            >
              Comparer
            </Button>
            <Button
              variante="danger"
              onClick={() => void confirmer()}
              disabled={enCours || !comparaison || !etat.peutRestaurer}
              data-testid="confirmer-instantane-bandeau"
            >
              Confirmer la restauration
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-[13px]">
          {enCours && <p role="status">Opération en cours…</p>}
          {erreur && (
            <Banner ton="danger" titre="Restauration indisponible">
              {erreur}
            </Banner>
          )}
          {!enCours && instantanes.length === 0 && !erreur && (
            <p>Aucun instantané disponible pour ce projet. La copie locale reste utilisable si elle existe.</p>
          )}
          <label className="flex flex-col gap-1">
            Instantané
            <select
              value={nom}
              disabled={enCours}
              onChange={(e) => {
                setNom(e.target.value);
                setComparaison(null);
                setErreur(null);
              }}
              className="min-h-10 rounded-ctl border border-line-strong bg-surface px-2 text-ink"
              data-testid="choix-instantane-bandeau"
            >
              <option value="">Choisir…</option>
              {instantanes.map((i) => (
                <option key={i.nom} value={i.nom} disabled={!i.complet}>
                  {i.nom}
                  {!i.complet ? ' (incomplet)' : ''}
                </option>
              ))}
            </select>
          </label>
          {comparaison && (
            <p role="status" data-testid="comparaison-instantane-bandeau">
              {comparaison.illisible === 'actuel'
                ? 'Le fichier actuel est illisible : la comparaison objet par objet est impossible. La version de l’instantané a été vérifiée et remplacera le fichier entier.'
                : `Depuis cet instantané : ${comparaison.crees.length} objets créés, ${comparaison.modifies.length} modifiés, ${comparaison.supprimes.length} supprimés. Restaurer annule ces changements dans ce fichier.`}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}
