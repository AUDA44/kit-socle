import { useState, type FormEvent } from 'react';
import { EcranAccueil } from '@core/app/EcranAccueil';
import { lien } from '@core/app/router';
import {
  dossierProjet,
  normaliserCodeProjet,
  validerSaisieProjet,
  type ErreursSaisieProjet,
  type SaisieProjet,
} from '@core/domain/projets';
import { FICHIERS_COLLECTIONS } from '@core/domain/collections';
import { FICHIER_PROJETS, FICHIER_UTILISATEURS } from '@core/storage/initialisation';
import { Banner, Button, Champ, classesBouton } from '@core/ui';
import { NOM_APPLICATION } from '@core/app/marque';
import { SOURCE_DISTANTE } from './acces';

interface PropsCommunes {
  occupe: boolean;
  erreur?: string | undefined;
}

function LienDemo({ principal = false }: { principal?: boolean }) {
  return (
    <a href={lien({ nom: 'demo' })} className={classesBouton(principal ? 'primaire' : 'fantome', 'md') + ' w-full'} data-testid="lien-demo">
      {principal ? 'Ouvrir la démonstration' : 'Découvrir l’application en démonstration'}
    </a>
  );
}

function BandeauErreur({ erreur }: { erreur?: string | undefined }) {
  if (!erreur) return null;
  return (
    <Banner ton="danger" titre="Accès au dossier impossible" data-testid="erreur-demarrage">
      {erreur}
    </Banner>
  );
}

export function EcranVerification() {
  return (
    <EcranAccueil titre={`Ouverture de ${NOM_APPLICATION}…`} data-testid="ecran-verification">
      <p role="status" className="m-0 text-muted">
        Vérification de l’accès au dossier partagé.
      </p>
    </EcranAccueil>
  );
}

/** SPEC §0.3 : navigateur sans File System Access API. */
export function EcranIncompatible() {
  return (
    <EcranAccueil titre="Navigateur non compatible" data-testid="ecran-incompatible">
      <Banner ton="verrou" titre="Ce navigateur ne peut pas ouvrir le dossier partagé">
        {NOM_APPLICATION} enregistre ses données directement dans le dossier partagé, ce que seuls Microsoft Edge et Google Chrome savent
        faire. Ouvrez {NOM_APPLICATION}.html avec Edge ou Chrome.
      </Banner>
      <LienDemo principal />
      <p className="m-0 text-[12px] leading-relaxed text-muted">
        La démonstration fonctionne dans ce navigateur avec des données fictives ; rien n’y est enregistré.
      </p>
    </EcranAccueil>
  );
}

/** SPEC §0.1 : premier lancement sur le poste (ou dossier à rechoisir). */
export function EcranChoisirDossier({ occupe, erreur, onChoisir }: PropsCommunes & { onChoisir: () => void }) {
  if (SOURCE_DISTANTE) {
    return (
      <EcranAccueil titre={NOM_APPLICATION} sousTitre={SOURCE_DISTANTE} data-testid="ecran-choisir-dossier">
        <p className="m-0 text-[14px] leading-relaxed text-ink-2">
          Les données de l’application n’ont pas pu être chargées. Vérifiez votre connexion au réseau puis réessayez.
        </p>
        <BandeauErreur erreur={erreur} />
        <Button variante="primaire" className="w-full" onClick={onChoisir} disabled={occupe} data-testid="bouton-choisir-dossier">
          Réessayer
        </Button>
        <LienDemo />
      </EcranAccueil>
    );
  }
  return (
    <EcranAccueil
      titre={`Choisir le dossier ${NOM_APPLICATION}`}
      sousTitre="Premier lancement sur ce poste"
      data-testid="ecran-choisir-dossier"
    >
      <p className="m-0 text-[14px] leading-relaxed text-ink-2">
        Sélectionnez le dossier partagé de l’équipe, celui qui contient <span className="font-mono">{NOM_APPLICATION}.html</span>. Le
        navigateur vous demandera l’autorisation de le lire et de le modifier ; ce choix est mémorisé sur ce poste.
      </p>
      <BandeauErreur erreur={erreur} />
      <Button
        variante="primaire"
        icone="dossier"
        className="w-full"
        onClick={onChoisir}
        disabled={occupe}
        data-testid="bouton-choisir-dossier"
      >
        Choisir le dossier…
      </Button>
      <LienDemo />
    </EcranAccueil>
  );
}

/** SPEC §0.2 : lancements suivants, la permission doit être redonnée d'un clic. */
export function EcranAutoriser({
  nom,
  occupe,
  erreur,
  onAutoriser,
  onChanger,
}: PropsCommunes & { nom: string; onAutoriser: () => void; onChanger: () => void }) {
  return (
    <EcranAccueil titre={`Dossier ${NOM_APPLICATION}`} sousTitre={`Dossier : ${nom}`} data-testid="ecran-autoriser">
      <Banner
        ton="info"
        titre="Cliquez pour autoriser l’accès au dossier"
        data-testid="bandeau-autoriser"
        actions={
          <Button variante="primaire" taille="sm" onClick={onAutoriser} disabled={occupe} data-testid="bouton-autoriser">
            Autoriser
          </Button>
        }
      >
        Le navigateur redemande cette permission à chaque nouvelle session.
      </Banner>
      <BandeauErreur erreur={erreur} />
      <Button variante="secondaire" icone="dossier" className="w-full" onClick={onChanger} disabled={occupe}>
        Choisir un autre dossier
      </Button>
    </EcranAccueil>
  );
}

function fichiersACreer(code: string): string[] {
  const dossier = dossierProjet(code || 'CODE');
  const projet = Object.values(FICHIERS_COLLECTIONS)
    .filter((f) => f.niveau === 'projet')
    .map((f) => `${dossier}/${f.chemin}`);
  return [FICHIER_PROJETS, FICHIER_UTILISATEURS, `${dossier}/projet.json`, ...projet];
}

/** Assistant d'initialisation d'un dossier vide (SPEC §0.1). */
export function AssistantInitialisation({
  nom,
  occupe,
  erreur,
  onValider,
  onChanger,
}: PropsCommunes & { nom: string; onValider: (saisie: SaisieProjet) => void; onChanger: () => void }) {
  const [saisie, setSaisie] = useState<SaisieProjet>({ code: '', nom: '' });
  const [erreurs, setErreurs] = useState<ErreursSaisieProjet>({});

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const resultat = validerSaisieProjet(saisie);
    if (!resultat.ok) {
      setErreurs(resultat.erreurs);
      return;
    }
    setErreurs({});
    onValider(resultat.projet);
  };

  return (
    <EcranAccueil titre="Initialiser le dossier" sousTitre={`Dossier : ${nom}`} data-testid="assistant-initialisation">
      <p className="m-0 text-[14px] leading-relaxed text-ink-2">
        Ce dossier ne contient pas encore de données {NOM_APPLICATION}. Indiquez le premier projet : {NOM_APPLICATION} crée les fichiers
        JSON nécessaires, sans toucher aux autres fichiers du dossier.
      </p>
      <form className="flex flex-col gap-[18px]" onSubmit={soumettre} noValidate>
        <Champ
          libelle="Code du projet"
          placeholder="DEMO-2026"
          autoComplete="off"
          value={saisie.code}
          onChange={(e) => setSaisie((s) => ({ ...s, code: e.target.value }))}
          onBlur={() => setSaisie((s) => ({ ...s, code: normaliserCodeProjet(s.code) }))}
          erreur={erreurs.code}
          aide="Lettres, chiffres, « - » ou « _ » ; il devient le nom du sous-dossier du projet."
          data-testid="champ-code-projet"
        />
        <Champ
          libelle="Nom du projet"
          placeholder="Projet de démonstration"
          autoComplete="off"
          value={saisie.nom}
          onChange={(e) => setSaisie((s) => ({ ...s, nom: e.target.value }))}
          erreur={erreurs.nom}
          data-testid="champ-nom-projet"
        />
        <details className="text-[13px] text-muted">
          <summary className="cursor-pointer">Fichiers qui seront créés</summary>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 font-mono text-[12px]" data-testid="fichiers-a-creer">
            {fichiersACreer(normaliserCodeProjet(saisie.code)).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </details>
        <BandeauErreur erreur={erreur} />
        <Button type="submit" variante="primaire" className="w-full" disabled={occupe} data-testid="bouton-initialiser">
          {occupe ? 'Création en cours…' : 'Créer la structure'}
        </Button>
      </form>
      <Button variante="fantome" className="w-full" onClick={onChanger} disabled={occupe}>
        Choisir un autre dossier
      </Button>
    </EcranAccueil>
  );
}
