import { useState, type FormEvent, type ReactNode } from 'react';
import { EcranAccueil } from '@core/app/EcranAccueil';
import { Banner, Button, Champ, Dialog } from '@core/ui';
import { erreursNouveauMotDePasse, LONGUEUR_MIN_MOT_DE_PASSE, type ErreursNouveauMotDePasse } from '../domain/comptes';

const AIDE = `${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins, avec au moins une lettre et un chiffre.`;

function messageDe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

interface FormulaireProps {
  /** Mot de passe actuel déjà connu (saisi à la connexion) : le champ « actuel » n'est pas demandé. */
  actuelConnu?: string;
  onValider: (actuel: string, nouveau: string) => Promise<void>;
  libelleValider: string;
  /** Boutons supplémentaires (Annuler, Se déconnecter). */
  autresActions?: ReactNode;
}

function FormulaireMotDePasse({ actuelConnu, onValider, libelleValider, autresActions }: FormulaireProps) {
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreurs, setErreurs] = useState<ErreursNouveauMotDePasse & { actuel?: string }>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const motActuel = actuelConnu ?? actuel;
    const trouvees: ErreursNouveauMotDePasse & { actuel?: string } = erreursNouveauMotDePasse({
      nouveau,
      confirmation,
      actuel: motActuel,
    });
    if (actuelConnu === undefined && !actuel) trouvees.actuel = 'Saisissez votre mot de passe actuel.';
    setErreurs(trouvees);
    setErreur(null);
    if (Object.keys(trouvees).length > 0) return;
    setOccupe(true);
    try {
      await onValider(motActuel, nouveau);
    } catch (err) {
      setErreur(messageDe(err));
      setOccupe(false);
    }
  };

  return (
    <form className="flex flex-col gap-[18px]" onSubmit={(e) => void soumettre(e)} noValidate data-testid="formulaire-mot-de-passe">
      {actuelConnu === undefined && (
        <Champ
          libelle="Mot de passe actuel"
          type="password"
          autoComplete="current-password"
          value={actuel}
          onChange={(e) => setActuel(e.target.value)}
          erreur={erreurs.actuel}
          data-testid="champ-mot-de-passe-actuel"
        />
      )}
      <Champ
        libelle="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        value={nouveau}
        onChange={(e) => setNouveau(e.target.value)}
        erreur={erreurs.nouveau}
        aide={AIDE}
        data-testid="champ-nouveau-mot-de-passe"
      />
      <Champ
        libelle="Confirmer le nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        value={confirmation}
        onChange={(e) => setConfirmation(e.target.value)}
        erreur={erreurs.confirmation}
        data-testid="champ-confirmation-mot-de-passe"
      />
      {erreur && (
        <Banner ton="danger" titre="Mot de passe non modifié" data-testid="erreur-mot-de-passe">
          {erreur}
        </Banner>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {autresActions}
        <Button type="submit" variante="primaire" disabled={occupe} data-testid="valider-mot-de-passe">
          {occupe ? 'Enregistrement…' : libelleValider}
        </Button>
      </div>
    </form>
  );
}

export interface ChangerMotDePassePageProps {
  nom: string;
  /** Mot de passe temporaire saisi à la connexion. */
  temporaire: string;
  onValider: (actuel: string, nouveau: string) => Promise<void>;
  onDeconnecter: () => void;
}

/** Changement obligatoire du mot de passe temporaire (hors coquille), avant tout accès à l'application. */
export function ChangerMotDePassePage({ nom, temporaire, onValider, onDeconnecter }: ChangerMotDePassePageProps) {
  return (
    <EcranAccueil titre="Nouveau mot de passe" sousTitre={nom} data-testid="page-changer-mot-de-passe">
      <Banner ton="verrou" titre="Mot de passe temporaire">
        Votre mot de passe a été réinitialisé par un administrateur. Choisissez un mot de passe personnel pour continuer.
      </Banner>
      <FormulaireMotDePasse
        actuelConnu={temporaire}
        onValider={onValider}
        libelleValider="Enregistrer et continuer"
        autresActions={
          <Button variante="fantome" onClick={onDeconnecter} data-testid="annuler-changement-obligatoire">
            Se déconnecter
          </Button>
        }
      />
    </EcranAccueil>
  );
}

export interface DialogueMotDePasseProps {
  ouvert: boolean;
  onFermer: () => void;
  onValider: (actuel: string, nouveau: string) => Promise<void>;
}

/** Dialogue « Changer le mot de passe » ouvert depuis le pied du menu. */
export function DialogueMotDePasse({ ouvert, onFermer, onValider }: DialogueMotDePasseProps) {
  return (
    <Dialog ouvert={ouvert} onFermer={onFermer} titre="Changer le mot de passe" largeur={440} data-testid="dialogue-mot-de-passe">
      {ouvert && (
        <FormulaireMotDePasse
          onValider={async (actuel, nouveau) => {
            await onValider(actuel, nouveau);
            onFermer();
          }}
          libelleValider="Enregistrer"
          autresActions={
            <Button variante="fantome" onClick={onFermer}>
              Annuler
            </Button>
          }
        />
      )}
    </Dialog>
  );
}
