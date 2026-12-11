import { useMemo, useState, type ChangeEvent } from 'react';
import { messageErreur, useDepot } from '@core/app/DepotProvider';
import type { OptionsProjet, Projet } from '@core/domain/types';
import { optionsProjetParDefaut } from '@core/projet/domain/projet';
import { recordsDe, useApp } from '@core/store';
import { Banner, Button, Card, CardTitle, Tag, useToast } from '@core/ui';
import { creerProjetAdministration, normaliserCopieSecondaire } from '../data/operations';
import { NOM_APPLICATION } from '@core/app/marque';

const CHAMP = 'min-h-10 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';

function messageOperation(e: unknown): string {
  return e instanceof Error ? e.message : messageErreur(e);
}

function ajusterLogo(fichier: File): Promise<string> {
  return createImageBitmap(fichier).then((image) => {
    const ratio = Math.min(1, 320 / image.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const contexte = canvas.getContext('2d');
    if (!contexte) throw new Error('Le navigateur ne peut pas préparer cette image.');
    contexte.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL('image/png');
  });
}

export function Projets() {
  const depotEtat = useDepot();
  const depot = depotEtat?.depot ?? null;
  const toast = useToast();
  const projets = useApp((etat) => recordsDe(etat, 'projets'));
  const utilisateurs = useApp((etat) => recordsDe(etat, 'users'));
  const tries = useMemo(() => [...projets].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), [projets]);
  const [codeSelectionne, setCodeSelectionne] = useState<string | null>(null);
  const selection = codeSelectionne ? (tries.find((projet) => projet.code === codeSelectionne) ?? null) : (tries[0] ?? null);
  const [brouillon, setBrouillon] = useState<Projet | null>(null);
  const [creation, setCreation] = useState(false);
  const [code, setCode] = useState('');
  const [nom, setNom] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Brouillon recopié de la sélection quand elle change (ajusté pendant le rendu, sans effet en cascade).
  const [selectionPrecedente, setSelectionPrecedente] = useState<Projet | null | undefined>(undefined);
  if (selection !== selectionPrecedente) {
    setSelectionPrecedente(selection);
    if (!selection) {
      if (codeSelectionne === null) setBrouillon(null);
    } else {
      if (codeSelectionne !== selection.code) setCodeSelectionne(selection.code);
      setBrouillon(structuredClone(selection));
    }
  }

  function modifierOptions<K extends keyof OptionsProjet>(cle: K, valeur: OptionsProjet[K]) {
    if (brouillon) setBrouillon({ ...brouillon, options: { ...brouillon.options, [cle]: valeur } });
  }

  async function enregistrer() {
    if (!depot || !selection || !brouillon) return;
    if (!brouillon.nom.trim()) {
      setErreur('Le nom du projet est obligatoire.');
      return;
    }
    try {
      const copieSecondaire = normaliserCopieSecondaire(brouillon.options.copieSecondaire ?? '');
      const maj: Projet = {
        ...brouillon,
        nom: brouillon.nom.trim(),
        options: { ...brouillon.options, copieSecondaire },
      };
      setEnCours(true);
      setErreur(null);
      await depot.mutate(
        'projets',
        (fichier) => ({
          ...fichier,
          records: fichier.records.map((projet) => (projet.code === selection.code ? maj : projet)),
        }),
        { motif: `Modification du projet ${selection.code}` },
      );
      setBrouillon(maj);
      toast.afficher({ message: `Les paramètres du projet ${selection.code} ont été enregistrés.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function creerProjet() {
    if (!depot) return;
    const codeNormalise = code.trim().toUpperCase();
    const nomNormalise = nom.trim();
    if (!/^[A-Z][A-Z0-9-]{1,31}$/.test(codeNormalise)) {
      setErreur('Le code doit commencer par une lettre et contenir uniquement des lettres, chiffres ou tirets (2 à 32 caractères).');
      return;
    }
    if (!nomNormalise) {
      setErreur('Le nom du projet est obligatoire.');
      return;
    }
    if (projets.some((projet) => projet.code.toUpperCase() === codeNormalise)) {
      setErreur(`Le code « ${codeNormalise} » est déjà utilisé.`);
      return;
    }
    setEnCours(true);
    setErreur(null);
    try {
      await creerProjetAdministration(depot, codeNormalise, nomNormalise, optionsProjetParDefaut());
      setCreation(false);
      setCode('');
      setNom('');
      setCodeSelectionne(codeNormalise);
      toast.afficher({ message: `Le projet ${codeNormalise} et son sous-dossier ont été créés.`, ton: 'succes' });
    } catch (e) {
      const message = messageOperation(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  async function choisirLogo(evenement: ChangeEvent<HTMLInputElement>) {
    const fichier = evenement.target.files?.[0];
    if (!fichier || !brouillon) return;
    try {
      modifierOptions('logo', await ajusterLogo(fichier));
      setErreur(null);
    } catch (e) {
      setErreur(messageOperation(e));
    } finally {
      evenement.target.value = '';
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="gestion-projets">
      <Card className="flex flex-col gap-4">
        <CardTitle
          titre="Projets"
          droite={
            <Button
              taille="sm"
              onClick={() => {
                setCreation((visible) => !visible);
                setErreur(null);
              }}
              data-testid="nouveau-projet"
            >
              {creation ? 'Annuler la création' : 'Nouveau projet'}
            </Button>
          }
        />
        <p className="m-0 text-[13px] text-muted">
          Chaque projet dispose de son propre sous-dossier de fichiers JSON, instantanés et journal.
        </p>
        {erreur && (
          <Banner ton="danger" titre="L’opération sur le projet a échoué">
            {erreur}
          </Banner>
        )}
        {creation && (
          <section
            className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line-soft p-4 md:grid-cols-3"
            aria-label="Création d’un projet"
          >
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Code du projet
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="VO-2027"
                className={CHAMP}
                data-testid="nouveau-projet-code"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Nom du projet
              <input value={nom} onChange={(event) => setNom(event.target.value)} className={CHAMP} data-testid="nouveau-projet-nom" />
            </label>
            <div className="flex items-end">
              <Button variante="primaire" onClick={() => void creerProjet()} disabled={enCours || !depot} data-testid="creer-projet">
                {enCours ? 'Création…' : 'Créer le projet'}
              </Button>
            </div>
            <p className="m-0 text-[12px] text-muted md:col-span-3">
              Le sous-dossier sera <span className="font-mono">projets/{code.trim().toUpperCase() || 'CODE'}</span>. Les référentiels et les
              collections du projet seront initialisés par le dépôt.
            </p>
          </section>
        )}
        {projets.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun projet n’est enregistré.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line-soft">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-surface-2 text-[12px] text-muted">
                <tr>
                  <th className="px-3 py-2">Projet</th>
                  <th className="px-3 py-2">Sous-dossier</th>
                  <th className="px-3 py-2">Utilisateurs</th>
                  <th className="px-3 py-2">Calendrier</th>
                </tr>
              </thead>
              <tbody>
                {tries.map((projet) => {
                  const nUtilisateurs = utilisateurs.filter((utilisateur) =>
                    Boolean(utilisateur.roles[projet.code] ?? utilisateur.roles['*']),
                  ).length;
                  const actif = selection?.code === projet.code;
                  return (
                    <tr key={projet.code} className={actif ? 'bg-accent-soft' : 'border-t border-line-soft'}>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCodeSelectionne(projet.code);
                            setErreur(null);
                          }}
                          aria-current={actif ? 'true' : undefined}
                          className="text-left font-medium text-ink hover:underline"
                        >
                          {projet.nom}
                          <span className="block font-mono text-[11px] text-muted">{projet.code}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2 font-mono text-[12px]">{projet.dossier}</td>
                      <td className="px-3 py-2">{nUtilisateurs}</td>
                      <td className="px-3 py-2">
                        {projet.options.pentecoteChomee ? 'Pentecôte chômée' : 'Pentecôte travaillée'}
                        {projet.options.alsaceMoselle ? ' · Alsace-Moselle' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selection && brouillon && (
        <Card className="flex flex-col gap-4" data-testid="fiche-projet">
          <CardTitle
            titre={`Paramètres · ${selection.nom}`}
            droite={<Tag ton={brouillon.actif ? 'succes' : 'neutre'}>{brouillon.actif ? 'Actif' : 'Inactif'}</Tag>}
          />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Code
              <input value={brouillon.code} readOnly className={`${CHAMP} bg-surface-2 font-mono`} />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Nom du projet
              <input
                value={brouillon.nom}
                onChange={(event) => setBrouillon({ ...brouillon, nom: event.target.value })}
                className={CHAMP}
                data-testid="fiche-projet-nom"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Sous-dossier
              <input value={brouillon.dossier} readOnly className={`${CHAMP} bg-surface-2 font-mono`} />
            </label>
            <label className="flex min-h-10 items-center gap-2 rounded-lg bg-surface-2 px-3 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={brouillon.actif}
                onChange={(event) => setBrouillon({ ...brouillon, actif: event.target.checked })}
                data-testid="fiche-projet-actif"
              />
              Projet actif
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted md:col-span-2">
              Titre affiché dans les exports et en-têtes
              <input
                value={brouillon.options.titre ?? ''}
                onChange={(event) => modifierOptions('titre', event.target.value || undefined)}
                className={CHAMP}
                data-testid="titre-projet"
              />
            </label>
          </div>

          <section className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line-soft p-3 md:grid-cols-2">
            <h3 className="m-0 text-[13px] font-semibold md:col-span-2">Calendrier</h3>
            <label className="flex min-h-10 items-center gap-2 rounded-lg bg-surface-2 px-3 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={brouillon.options.pentecoteChomee}
                onChange={(event) => modifierOptions('pentecoteChomee', event.target.checked)}
              />
              Lundi de Pentecôte chômé
            </label>
            <label className="flex min-h-10 items-center gap-2 rounded-lg bg-surface-2 px-3 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={brouillon.options.alsaceMoselle}
                onChange={(event) => modifierOptions('alsaceMoselle', event.target.checked)}
              />
              Jours fériés d’Alsace-Moselle
            </label>
          </section>
          <section className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line-soft p-3 md:grid-cols-2">
            <h3 className="m-0 text-[13px] font-semibold md:col-span-2">Présentation et sauvegarde</h3>
            <label className="flex flex-col gap-1 text-[12px] text-muted md:col-span-2">
              Dossier de copie secondaire (chemin relatif au dossier {NOM_APPLICATION}, vide pour désactiver)
              <input
                value={brouillon.options.copieSecondaire ?? ''}
                onChange={(event) => modifierOptions('copieSecondaire', event.target.value || null)}
                placeholder="sauvegardes-secondaires"
                className={CHAMP}
                data-testid="copie-secondaire-projet"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              Logo (image redimensionnée à 320 px de haut maximum)
              <input
                type="file"
                accept="image/*"
                onChange={(event) => void choisirLogo(event)}
                className="text-[13px] file:mr-2 file:rounded-lg file:border file:border-line-strong file:bg-surface file:px-3 file:py-2"
                data-testid="logo-projet"
              />
            </label>
            <div className="flex items-center gap-3">
              {brouillon.options.logo && (
                <img src={brouillon.options.logo} alt={`Logo ${brouillon.nom}`} className="max-h-20 max-w-48 object-contain" />
              )}
              {brouillon.options.logo && (
                <Button taille="sm" onClick={() => modifierOptions('logo', undefined)}>
                  Retirer le logo
                </Button>
              )}
            </div>
          </section>
          <Button variante="primaire" onClick={() => void enregistrer()} disabled={enCours || !depot} data-testid="enregistrer-projet">
            {enCours ? 'Enregistrement…' : 'Enregistrer les paramètres'}
          </Button>
        </Card>
      )}
    </div>
  );
}
