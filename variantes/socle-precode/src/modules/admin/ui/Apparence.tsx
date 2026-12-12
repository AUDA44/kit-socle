import { useState } from 'react';
import { messageErreur, useDepot } from '@core/app/DepotProvider';
import { useTheme } from '@core/app/ThemeProvider';
import { apparenceDepuisDocuments, documentApparence, memeApparence, remplacerDocumentApparence } from '@core/apparence/domain/apparence';
import { useSessionOptionnelle } from '@core/auth/ui/contexte';
import { recordsDe, useApp } from '@core/store';
import { estModeSobre, REGLAGES_SOBRES, themesProposables, type ParametresApparence } from '@core/themes';
import { Banner, Button, Card, CardTitle, Dialog, Segmented, Tag, cx, useToast } from '@core/ui';

const MODES: ReadonlyArray<{ valeur: ParametresApparence['mode']; libelle: string }> = [
  { valeur: 'utilisateur', libelle: 'Au choix de chacun' },
  { valeur: 'clair', libelle: 'Toujours clair' },
  { valeur: 'sombre', libelle: 'Toujours sombre' },
];

function dateLisible(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

/**
 * Administration › Apparence (S12) : thème de toute l'application, mode clair / sombre, décor, transparence.
 * « Prévisualiser pour moi » n'agit que sur ce poste et cette session ; « Appliquer à toute l'application » enregistre
 * `_admin/parametres.json` (journalisé par le dépôt), que tous les postes appliquent au prochain chargement des données.
 */
export function Apparence() {
  const depot = useDepot()?.depot ?? null;
  const session = useSessionOptionnelle();
  const toast = useToast();
  const { definirApparence } = useTheme();
  const documents = useApp((etat) => recordsDe(etat, 'parametres'));
  const enregistree = apparenceDepuisDocuments(documents);
  const derniere = documents.find((d) => d.id === 'apparence');
  const [brouillon, setBrouillon] = useState<ParametresApparence>(enregistree);
  const [confirmation, setConfirmation] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const themes = themesProposables();
  const modifie = !memeApparence(brouillon, enregistree);
  const modifier = (changement: Partial<ParametresApparence>) => setBrouillon((b) => ({ ...b, ...changement }));

  const previsualiser = () => {
    definirApparence(brouillon, { memoriser: false });
    toast.afficher({ message: 'Aperçu pour vous seulement, jusqu’au prochain chargement de l’application.', ton: 'info' });
  };

  const appliquer = async () => {
    if (!depot) return;
    setEnCours(true);
    setErreur(null);
    try {
      const doc = documentApparence(brouillon, session?.utilisateur.login ?? 'inconnu', new Date(depot.maintenant()).toISOString());
      await depot.mutate('parametres', (fichier) => ({ ...fichier, records: remplacerDocumentApparence(fichier.records, doc) }), {
        motif: 'Apparence de l’application',
      });
      definirApparence(brouillon);
      setConfirmation(false);
      toast.afficher({ message: 'L’apparence est appliquée à toute l’application.', ton: 'succes' });
    } catch (e) {
      const message = messageErreur(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="gestion-apparence">
      {erreur && (
        <Banner ton="danger" titre="Apparence non enregistrée">
          {erreur}
        </Banner>
      )}
      <Card>
        <CardTitle
          titre="Thème de l’application"
          droite={derniere?.modifieLe ? `Modifié le ${dateLisible(derniere.modifieLe)} par ${derniere.modifiePar ?? 'inconnu'}` : null}
        />
        <div
          className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3"
          role="radiogroup"
          aria-label="Thème de l’application"
        >
          {themes.map((t) => {
            const choisi = brouillon.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={choisi}
                onClick={() => modifier({ theme: t.id })}
                data-testid={`theme-${t.id}`}
                className={cx(
                  'flex flex-col gap-2 rounded-ctl border p-3 text-left transition-colors',
                  choisi ? 'border-accent ring-2 ring-accent/40' : 'border-line hover:border-line-strong',
                )}
              >
                <span className="flex gap-1.5" aria-hidden="true">
                  {(['clair', 'sombre'] as const).map((m) => (
                    <span
                      key={m}
                      className="flex h-10 flex-1 items-end gap-1 rounded-md border border-line p-1.5"
                      style={{ background: t.apercu[m].fond }}
                    >
                      <span className="h-4 flex-1 rounded-sm" style={{ background: t.apercu[m].surface }} />
                      <span className="h-4 w-4 rounded-full" style={{ background: t.apercu[m].accent }} />
                    </span>
                  ))}
                </span>
                <span className="text-[14px] font-medium text-ink">{t.nom}</span>
                <span className="text-[12px] text-muted">{t.description}</span>
              </button>
            );
          })}
        </div>
      </Card>
      <Card>
        <CardTitle titre="Affichage" droite={estModeSobre(brouillon) ? <Tag ton="succes">Mode sobre actif</Tag> : null} />
        <div className="mt-3 flex flex-col gap-3">
          <Segmented libelle="Mode clair ou sombre" options={MODES} valeur={brouillon.mode} onChange={(mode) => modifier({ mode })} />
          <label className="flex items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              checked={brouillon.decor}
              onChange={(e) => modifier({ decor: e.target.checked })}
              data-testid="option-decor"
            />
            Halos et décors animés du thème
          </label>
          <label className="flex items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              checked={brouillon.transparenceReduite}
              onChange={(e) => modifier({ transparenceReduite: e.target.checked })}
              data-testid="option-transparence"
            />
            Réduire la transparence pour tous
          </label>
          <div>
            <Button onClick={() => modifier(REGLAGES_SOBRES)} data-testid="mode-sobre">
              Mode sobre (moins d’énergie)
            </Button>
          </div>
        </div>
      </Card>
      <div className="flex flex-wrap gap-2">
        <Button onClick={previsualiser} data-testid="previsualiser-apparence">
          Prévisualiser pour moi
        </Button>
        <Button variante="primaire" disabled={!modifie || !depot} onClick={() => setConfirmation(true)} data-testid="appliquer-apparence">
          Appliquer à toute l’application
        </Button>
      </div>
      <Dialog
        ouvert={confirmation}
        onFermer={() => setConfirmation(false)}
        titre="Appliquer cette apparence à toute l’application ?"
        description="Tous les utilisateurs la verront au prochain chargement de leurs données."
        data-testid="confirmer-apparence"
        actions={
          <>
            <Button onClick={() => setConfirmation(false)}>Annuler</Button>
            <Button variante="primaire" disabled={enCours} onClick={() => void appliquer()} data-testid="confirmer-appliquer-apparence">
              Appliquer
            </Button>
          </>
        }
      />
    </div>
  );
}
